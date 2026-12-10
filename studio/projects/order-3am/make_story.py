# Writes story.json for "ออเดอร์ตีสาม": one shot per beat, cues = phrase indices in words.json.
#   python3 projects/order-3am/make_story.py
import json, math, os

HERE = os.path.dirname(os.path.abspath(__file__))
CAR = (4.0, -5.0)                 # family car, nose to +Z, parked against the back fence
BONNET_BAG = [2.4, 2.4, -1.4]     # where the rider leaves the porridge
MIRROR_BAG = [1.15, 1.95, -3.05]  # coin bag hanging under the street-side mirror
DRIVER = [2.8, -4.7]              # driver's seat (actor y -0.4)
BADGE = [4.0, 2.86, -3.2]

shots = []


def cam(pos, target, push=0.1, fov=47, rise=0.0):
    """push-in: the camera travels `push` of the way to the target over the shot."""
    end = [p + (t - p) * push for p, t in zip(pos, target)]
    end[1] += rise
    return {"fov": fov, "keys": [{"u": 0, "pos": list(pos), "target": list(target)},
                                 {"u": 1, "pos": [round(v, 3) for v in end], "target": list(target), "ease": "linear"}]}


def face_cam(head, toward, dist=8.0, y=None, side=0.0, push=0.1):
    """close-up: camera `dist` away from a head at `head` (x, y, z), in the direction `toward` (degrees, 0 = +Z)."""
    a = math.radians(toward + side)
    pos = [head[0] + math.sin(a) * dist, (y if y is not None else head[1]) + 0.2, head[2] + math.cos(a) * dist]
    return cam(pos, head, push)


def actor(ch, pos, yaw=0, clips=None, faces=None, **kw):
    a = {"character": ch, "pos": list(pos), "yaw": yaw}
    if ch == "kid":
        a["scale"] = 0.72
    if clips:
        a["clips"] = [{"clip": c, "at": at} for c, at in clips]
    a["faces"] = [{"f": f, "v": v} for f, v in (faces or [(0, "neutralTalk")])]
    a.update(kw)
    return a


def car(fog=1.0, **kw):
    return {"type": "car", "pos": [CAR[0], 0, CAR[1]], "rotY": 0, "color": "#3e4a5a", "fog": fog, **kw}


def night_back(cue, sid, camera, actors=(), vfx=(), coin=True, bag=False, carOn=True, fog=1.0, house=None, carKw=None, **kw):
    v = []
    if carOn:
        v.append(car(fog, **(carKw or {})))
        if coin:
            v.append({"type": "coinBag", "pos": MIRROR_BAG, "hang": 0.35, "scale": 1.3, **({"short": True} if kw.pop("short", False) else {})})
    if bag:
        v.append({"type": "jokBag", "pos": BONNET_BAG, "rotY": 20})
    v += list(vfx)
    h = {"z": 0, "mode": "back", "backDoor": 0, "kitchenLit": False}
    h.update(house or {})
    shots.append({"id": sid, "cue": cue, "set": "thaiSoi", "look": kw.pop("look", "NIGHT_SOI"),
                  "setParams": {"house": h, **kw.pop("setParams", {})},
                  "actors": list(actors), "camera": camera, "vfx": v, "motionBlur": "off",
                  "shadow": kw.pop("shadow", {"focus": [3, 0, -2], "extent": 30}), **kw})


def front(cue, sid, camera, actors=(), vfx=(), look="DUSK_SOI", porch=True, lamps=True, **kw):
    sp = {"house": {"z": 0, "mode": "front", "porchLit": porch}}
    if not lamps:
        sp["poles"] = {"on": False}
    shots.append({"id": sid, "cue": cue, "set": "thaiSoi", "look": look, "setParams": sp,
                  "actors": list(actors), "camera": camera, "vfx": list(vfx), "motionBlur": "off",
                  "shadow": {"focus": [9, 0, 0], "extent": 24}, **kw})


def insert(cue, sid, obj, dist=2.6, height=3.6, at=(-1.0, 24.0), tilt=-6, push=0.14, look="NIGHT_SOI", mode="back", **kw):
    """a prop held up in front of the lens, the soi falling away behind it (phone, note)."""
    o = dict(obj); o["pos"] = [at[0], height, at[1]]; o.setdefault("rotX", tilt)
    pos = [at[0] + 0.15, height + 0.1, at[1] + dist]
    shots.append({"id": sid, "cue": cue, "set": "thaiSoi", "look": look,
                  "setParams": {"house": {"z": 0, "mode": mode, "porchLit": True}, **kw.pop("setParams", {})},
                  "actors": [], "camera": cam(pos, [at[0], height, at[1]], push), "vfx": [o], "motionBlur": "off", **kw})


PHONE = {"type": "phone", "rotY": 0}
NOTE_KID = "ห้ามกดกิ่ง.\nวางไว้ที่รถ"
RIDER_HEAD = lambda x, z: [x, 4.7, z]
BIKE_AT_DROP = {"type": "motorbike", "pos": [-1.6, 0, 1.5], "rotY": 180}

# ---------------------------------------------------------------- hook: the order (0-10)
insert(0, "00_clock", {**PHONE, "mode": "clock", "time": "03:00", "date": "วันอังคาร"}, dist=2.9)
insert(1, "01_order", {**PHONE, "time": "03:00"}, dist=2.7, tilt=-4)
night_back(2, "02_bag_on_box", cam([-1.6, 5.6, 4.8], [-1.6, 4.4, 1.9], 0.15),
           vfx=[BIKE_AT_DROP, {"type": "jokBag", "pos": [-1.6, 4.0, 1.9], "rotY": 15}], carOn=False)
shots.append({**shots[0], "id": "03_items", "cue": 3,
              "camera": cam([-0.9, 3.95, 25.35], [-1.0, 3.95, 24.0], 0.12), "vfx": [{**PHONE, "pos": [-1.0, 3.6, 24.0], "rotX": -4}]})
night_back(5, "04_same_house", cam([-3.0, 14.0, 26.0], [5.0, 2.0, -3.0], 0.12), fog=1.0,
           shadow={"focus": [3, 0, 0], "extent": 50})
shots.append({**shots[1], "id": "05_note_field", "cue": 6,
              "camera": cam([-0.9, 3.25, 25.3], [-1.0, 3.25, 24.0], 0.12)})
insert(7, "06_note", {"type": "note", "text": NOTE_KID, "upright": True, "w": 1.6}, dist=2.3, height=3.8, tilt=0, push=0.18)
front(9, "07_bell", cam([5.4, 2.3, 4.6], [7.4, 1.6, 3.3], 0.2), look="NIGHT_SOI")
night_back(10, "08_misspelt", face_cam(RIDER_HEAD(-0.4, 0.4), 205, 7.8),
           actors=[actor("rider", (-0.4, 0.4), 205, faces=[(0, "deadpan")], look=[0.03, 0.01])], vfx=[BIKE_AT_DROP])

# ---------------------------------------------------------------- the rider (11-14)
night_back(11, "09_rides", cam([-4.2, 4.2, 4.5], [0.5, 3.6, 14.0], 0.14),
           actors=[actor("rider", (0.5, 14.0), 180, [("ride", 0)], [(0, "neutralTalk")], talk=[11, 11])],
           vfx=[{"type": "motorbike", "pos": [0.5, 0, 14.0], "rotY": 180, "light": True}], coin=False)
night_back(12, "10_seen_a_lot", face_cam(RIDER_HEAD(0.5, 14.0), 200, 7.8, y=4.7),
           actors=[actor("rider", (0.5, 14.0), 180, [("ride", 0)], [(0, "smug")])],
           vfx=[{"type": "motorbike", "pos": [0.5, 0, 14.0], "rotY": 180, "light": True}], coin=False)
night_back(14, "11_three_things", face_cam(RIDER_HEAD(0.0, 3.5), 200, 7.8),
           actors=[actor("rider", (0.0, 3.5), 200, [("pointUp", 6)], [(0, "neutralTalk"), (14, "worried")], talk=[14, 14])])

# ---------------------------------------------------------------- three oddities (15-26)
night_back(15, "12_one_car", cam([-2.5, 4.2, 9.0], [4.0, 2.4, -5.0], 0.12), coin=False)
night_back(16, "13_parked_back", cam([-4.0, 11.0, 12.0], [5.0, 1.5, -4.0], 0.1), coin=False,
           shadow={"focus": [4, 0, -2], "extent": 40})
night_back(17, "14_never_moves", cam([0.6, 1.0, -0.6], [1.75, 0.8, -1.8], 0.16), coin=False)   # front tyre, low
night_back(18, "15_two_glass", cam([-0.8, 3.6, -2.0], [2.6, 3.2, -4.6], 0.12), coin=False)
night_back(19, "16_misted", cam([0.2, 3.4, -3.4], [1.6, 3.2, -4.8], 0.2), coin=False)
night_back(20, "17_three_mirror", cam([-2.0, 3.6, 0.2], [1.15, 2.4, -3.05], 0.12))
night_back(21, "18_money_bag", cam([-0.3, 2.5, -1.9], [1.15, 2.3, -3.05], 0.18))
night_back(23, "19_tied_mirror", cam([-0.6, 3.6, -3.6], [1.2, 2.9, -3.05], 0.16))
night_back(24, "20_all_coins", cam([0.35, 2.35, -2.55], [1.15, 2.25, -3.05], 0.2))
night_back(25, "21_exact", face_cam(RIDER_HEAD(-0.2, -1.6), 230, 7.8),
           actors=[actor("rider", (-0.2, -1.6), 130, faces=[(0, "neutralTalk"), (28, "dotSmile")], talk=[25, 26], look=[0.03, 0.03])])

# ---------------------------------------------------------------- guesses (27-33)
night_back(27, "22_three_guesses", face_cam(RIDER_HEAD(-0.5, 2.0), 210, 7.8),
           actors=[actor("rider", (-0.5, 2.0), 210, [("pointUp", 4)], [(0, "smug")], talk=[27, 27], look=[0.04, -0.03])])
night_back(28, "23_ghost", cam([-1.0, 2.6, -0.5], [4.0, 3.0, -5.0], 0.25), coin=False,
           lookOverrides={"fog": {"density": 0.05}})
night_back(29, "24_debtor", face_cam(RIDER_HEAD(-0.5, 2.0), 160, 7.8),
           actors=[actor("rider", (-0.5, 2.0), 160, faces=[(0, "nervous")], look=[0.04, 0.0])])
front(30, "25_kicked_out", cam([1.0, 5.2, 4.5], [9.5, 3.8, 0.0], 0.1), look="NIGHT_SOI",
      actors=[actor("mom", (10.3, -0.4), -90, [("pointUp", 4)], [(0, "angryTalk")], talk=[30, 30]),
              actor("dadHome", (8.0, 1.6), -120, [("walk", 0)], [(0, "worried")], path=[{"f": 0, "pos": [9.2, 0.8]}, {"f": 50, "pos": [7.0, 2.6]}])])
night_back(31, "26_didnt_ask", face_cam(RIDER_HEAD(0.6, -1.4), 240, 7.8),
           actors=[actor("rider", (0.6, -1.4), 240, faces=[(0, "deadpan")])], bag=True)
night_back(32, "27_just_drop", cam([-3.2, 5.0, 2.8], [1.6, 3.4, -1.4], 0.12),
           actors=[actor("rider", (0.6, -1.4), 90, [("reachForward", 2)], [(0, "deadpan")])], bag=True)
night_back(34, "28_one_month", cam([-4.0, 16.0, 28.0], [4.0, 1.0, -4.0], 0.1), shadow={"focus": [3, 0, 0], "extent": 50})
insert(35, "29_two_months", {**PHONE, "mode": "clock", "time": "03:00", "date": "สองเดือนต่อมา"}, dist=2.9)

# ---------------------------------------------------------------- the short night (36-43)
night_back(36, "30_one_night", cam([-2.5, 5.0, 6.0], [1.0, 3.4, -3.0], 0.12),
           actors=[actor("rider", (0.0, -1.9), 140, faces=[(0, "neutralTalk")])], vfx=[BIKE_AT_DROP])
night_back(37, "31_short", cam([0.35, 2.35, -2.55], [1.15, 2.25, -3.05], 0.2), short=True)
night_back(38, "32_note_attached", cam([-0.2, 2.9, -2.2], [1.15, 2.3, -3.05], 0.16), short=True,
           vfx=[{"type": "note", "pos": [1.0, 1.65, -2.95], "text": "ขอโทษครับ", "upright": True, "w": 0.7, "rotY": -60}])
insert(39, "33_sorry", {"type": "note", "text": "ขอโทษครับ.\nกะปุกหมดแล้ว.", "upright": True, "w": 1.6}, dist=2.3, height=3.8, tilt=0, push=0.16)
insert(41, "34_last_night", {"type": "note", "text": "ขอโทษครับ.\nกะปุกหมดแล้ว.\nคืนนี้คืนสุดท้าย.", "upright": True, "w": 1.6},
       dist=1.9, height=3.6, tilt=0, push=0.12)
front(42, "35_piggy", cam([8.6, 2.2, 4.6], [10.4, 1.6, 2.4], 0.18), look="NIGHT_SOI",
      vfx=[{"type": "piggy", "pos": [10.4, 1.2, 2.4], "rotY": -110}, {"type": "coins", "pos": [10.1, 1.21, 1.6], "count": 2}])
night_back(43, "36_what_adult", face_cam(RIDER_HEAD(0.0, -1.9), 220, 7.8), short=True,
           actors=[actor("rider", (0.0, -1.9), 140, faces=[(0, "hollowShock"), (40, "worried")], look=[0.02, 0.03])])

# ---------------------------------------------------------------- the rider waits (44-48)
night_back(44, "37_that_night", cam([-3.5, 6.0, 30.0], [2.0, 2.5, -4.0], 0.12), short=True,
           actors=[actor("rider", (-1.6, 18.0), 180, [("ride", 0)])],
           vfx=[{"type": "motorbike", "pos": [-1.6, 0, 18.0], "rotY": 180, "light": True}])
night_back(45, "38_drop_again", cam([-1.8, 4.6, 1.8], [2.0, 3.0, -1.4], 0.14), short=True, bag=True,
           actors=[actor("rider", (0.6, -1.4), 90, [("reachForward", 2)], [(0, "deadpan")])])
night_back(46, "39_and_stayed", face_cam(RIDER_HEAD(0.4, -0.6), 200, 7.8), short=True, bag=True,
           actors=[actor("rider", (0.4, -0.6), 200, faces=[(0, "grittedAngry")], look=[0.0, 0.0])])
night_back(47, "40_lights_off", cam([-1.0, 3.4, 30.4], [-2.0, 3.0, 26.0], 0.12), short=True,
           vfx=[{"type": "motorbike", "pos": [-2.0, 0, 26.0], "rotY": 180, "light": False}])
night_back(48, "41_waits", cam([-3.4, 6.0, 33.5], [3.0, 2.6, -4.0], 0.1), short=True, bag=True,
           actors=[actor("rider", (-2.0, 26.0), 180, [("sit", 0)], [(0, "deadpan")], y=0.0)],
           vfx=[{"type": "motorbike", "pos": [-2.0, 0, 26.0], "rotY": 180, "light": False}])

# ---------------------------------------------------------------- dad (49-59)
insert(49, "42_0310", {**PHONE, "mode": "clock", "time": "03:10", "date": "คืนสุดท้าย"}, dist=2.9)
night_back(50, "43_door_opens", cam([-3.5, 4.4, 4.0], [2.4, 2.6, -3.6], 0.12), short=True, bag=True, fog=0.8,
           carKw={"doorOpen": 0, "doorF0": 4, "doorF1": 26})
night_back(51, "44_man_out", cam([-4.0, 4.8, 3.0], [1.0, 3.8, -4.0], 0.12), short=True, bag=True, fog=0.6, carKw={"doorOpen": 1},
           actors=[actor("dad", (1.4, -4.5), 200, [("walk", 0)], [(0, "worried")], path=[{"f": 0, "pos": [1.9, -4.6]}, {"f": 34, "pos": [0.6, -3.6]}])])
night_back(52, "45_shirt", cam([-2.6, 4.0, 0.6], [0.6, 3.3, -3.6], 0.14), short=True, bag=True, fog=0.6, carKw={"doorOpen": 1},
           actors=[actor("dad", (0.6, -3.6), 220, faces=[(0, "worried")], look=[0.02, 0.0])])
night_back(53, "46_tie", cam([-1.2, 3.7, -1.6], [0.6, 3.5, -3.6], 0.18), short=True, bag=True, fog=0.6, carKw={"doorOpen": 1},
           actors=[actor("dad", (0.6, -3.6), 220, faces=[(0, "worried")])])
night_back(55, "47_badge", cam([2.2, 4.4, -2.2], BADGE, 0.2), short=True, fog=0.0, carKw={"doorOpen": 1},
           vfx=[{"type": "badge", "pos": BADGE, "rotY": 20}])
night_back(57, "48_takes_jok", cam([-3.4, 4.8, 3.6], [1.6, 3.4, -1.6], 0.12), short=True, bag=True, fog=0.6, carKw={"doorOpen": 1},
           actors=[actor("dad", (0.7, -1.5), 90, [("reachForward", 6)], [(0, "worried")])])
night_back(58, "49_looks_around", face_cam([0.7, 4.7, -1.5], 260, 7.8), short=True, bag=True, fog=0.6, carKw={"doorOpen": 1},
           actors=[actor("dad", (0.7, -1.5), 270, [("sneakLook", 0)], [(0, "nervous")])])
night_back(59, "50_eats_in_car", cam([-5.5, 4.6, -5.6], [2.8, 3.5, -4.7], 0.12), short=True, fog=0.2, carKw={"doorOpen": 1},
           actors=[actor("dad", DRIVER, 0, [("sitEat", 0)], [(0, "worried")], y=-0.4)],
           vfx=[{"type": "badge", "pos": BADGE, "rotY": 20}])

# ---------------------------------------------------------------- the kid (60-68)
night_back(60, "51_back_door", cam([-1.5, 4.2, 8.5], [6.6, 2.4, 0.0], 0.12), short=True, fog=1.0,
           house={"backDoor": 0, "backDoorTo": 0.7, "backDoorF0": 6, "backDoorF1": 40, "kitchenLit": True})
night_back(61, "52_small_boy", face_cam([6.3, 3.4, 0.4], 240, 6.4, y=3.6), short=True, fog=1.0,
           house={"backDoor": 0.7, "kitchenLit": True},
           actors=[actor("kid", (6.3, 0.4), 240, [("sneakLook", 0)], [(0, "worried")])])
night_back(62, "53_pyjamas", cam([1.0, 3.2, 3.6], [6.0, 2.0, 0.3], 0.12), short=True, fog=1.0,
           house={"backDoor": 0.7, "kitchenLit": True},
           actors=[actor("kid", (6.0, 0.3), 235, faces=[(0, "worried")])])
night_back(63, "54_sneaks_out", cam([-1.0, 4.2, 6.0], [4.8, 2.0, -1.0], 0.12), short=True, fog=1.0,
           house={"backDoor": 0.7, "kitchenLit": True},
           actors=[actor("kid", (5.9, 0.4), 220, [("walk", 0), ("sneakLook", 0)], [(0, "nervous")],
                         path=[{"f": 0, "pos": [6.2, 0.6]}, {"f": 40, "pos": [4.9, 1.6]}])])
night_back(64, "55_not_for_dad", cam([-3.0, 5.5, -10.5], [5.2, 2.6, 1.0], 0.1), short=True, fog=0.9,
           house={"backDoor": 0.7, "kitchenLit": True},
           actors=[actor("kid", (4.9, 1.6), 200, faces=[(0, "worried")]),
                   actor("dad", DRIVER, 0, [("sitEat", 0)], [(0, "worried")], y=-0.4)])
night_back(65, "56_checks_bag", face_cam([4.6, 3.4, 1.5], 200, 6.2, y=3.8), short=True, fog=1.0,
           house={"backDoor": 0.7, "kitchenLit": True},
           actors=[actor("kid", (4.6, 1.5), 200, faces=[(0, "worried")], look=[0.0, 0.04])])
night_back(66, "57_gone", cam([3.6, 3.6, 1.2], [3.0, 2.4, -1.4], 0.16), short=True, fog=1.0,
           house={"backDoor": 0.7, "kitchenLit": True})
night_back(67, "58_smiles", face_cam([4.6, 3.4, 1.5], 200, 6.0, y=3.6), short=True, fog=1.0,
           house={"backDoor": 0.7, "kitchenLit": True},
           actors=[actor("kid", (4.6, 1.5), 200, faces=[(0, "bigHappy")])])
night_back(68, "59_back_inside", cam([-1.6, 4.6, 7.5], [6.4, 2.2, 0.2], 0.12), short=True, fog=1.0,
           house={"backDoor": 0.7, "backDoorTo": 0.0, "backDoorF0": 26, "backDoorF1": 46, "kitchenLit": True},
           actors=[actor("kid", (5.4, 1.2), 70, [("walk", 0)], [(0, "dotSmile")],
                         path=[{"f": 0, "pos": [5.0, 1.4]}, {"f": 26, "pos": [7.4, 0.2]}])])

# ---------------------------------------------------------------- realisation (69-82)
night_back(69, "60_understood", face_cam(RIDER_HEAD(-2.0, 26.0), 200, 7.8), short=True,
           actors=[actor("rider", (-2.0, 26.0), 180, [("sit", 0)], [(0, "hollowShock"), (16, "worried")], y=0.0)],
           vfx=[{"type": "motorbike", "pos": [-2.0, 0, 26.0], "rotY": 180, "light": False}])
night_back(70, "61_jobless", cam([-1.6, 4.0, -3.4], [2.8, 3.6, -4.6], 0.14), short=True, fog=0.2, carKw={"doorOpen": 1},
           actors=[actor("dad", DRIVER, -40, [("sit", 0)], [(0, "worried")], y=-0.4, look=[0.0, 0.04])],
           vfx=[{"type": "badge", "pos": BADGE, "rotY": 20}])
night_back(71, "62_told_no_one", cam([-1.0, 3.8, -4.4], [2.8, 3.6, -4.7], 0.16), short=True, fog=0.2, carKw={"doorOpen": 1},
           actors=[actor("dad", DRIVER, -60, [("sit", 0)], [(0, "blank")], y=-0.4, look=[0.0, 0.05])])
front(72, "63_morning_tie", cam([0.5, 5.0, 6.0], [8.8, 3.8, 0.0], 0.12), look="DUSK_SOI", porch=False, lamps=False,
      actors=[actor("dad", (9.4, 0.0), -100, [("walk", 0)], [(0, "dotSmile")], path=[{"f": 0, "pos": [9.8, 0.0]}, {"f": 50, "pos": [7.2, 1.0]}]),
              actor("mom", (10.4, -1.2), -90, [("wave", 6)], [(0, "happyArcs")]),
              actor("kid", (10.3, 1.4), -100, faces=[(0, "bigHappy")])])
front(73, "64_night_shift", cam([1.5, 5.0, 4.0], [9.2, 3.8, 0.4], 0.12), look="NIGHT_SOI",
      actors=[actor("dad", (7.6, 1.4), 60, [("wave", 4)], [(0, "dotSmile")], talk=[73, 73]),
              actor("mom", (10.4, -0.6), -100, faces=[(0, "dotSmile")])])
night_back(74, "65_sleeps_in_car", cam([-1.8, 4.4, -3.6], [2.8, 3.3, -4.7], 0.12), fog=0.8, coin=False,
           actors=[actor("dad", DRIVER, 0, [("sit", 0)], [(0, "eyesClosedTalk")], y=-0.4, blink=False)])
night_back(75, "66_ten_metres", cam([-2.0, 22.0, 10.0], [8.0, 0.0, -2.0], 0.1), fog=1.0, coin=False,
           house={"kitchenLit": True}, shadow={"focus": [6, 0, -2], "extent": 40})
front(76, "67_nobody_knows", cam([3.0, 5.0, 2.5], [10.2, 4.6, -0.4], 0.12), look="NIGHT_SOI",
      actors=[actor("mom", (10.4, -0.4), -100, faces=[(0, "dotSmile")])])
night_back(77, "68_except_one", cam([3.0, 3.6, 4.4], [6.6, 3.2, 0.6], 0.16), fog=1.0,
           house={"backDoor": 0.25, "kitchenLit": True},
           actors=[actor("kid", (7.4, 0.6), 240, faces=[(0, "worried")], look=[0.03, 0.0])])
night_back(78, "69_dad_doesnt_know", cam([-4.6, 4.4, -5.4], [2.8, 3.5, -4.7], 0.14), fog=0.2, coin=False, carKw={"doorOpen": 1},
           actors=[actor("dad", DRIVER, 0, [("sitEat", 0)], [(0, "worried")], y=-0.4)])
front(79, "70_who_ordered", cam([7.2, 3.6, 5.6], [10.2, 2.8, 1.8], 0.14), look="NIGHT_SOI",
      actors=[actor("kid", (10.2, 1.8), -140, [("holdOut", 2)], [(0, "dotSmile")], look=[0.0, 0.04])],
      vfx=[{"type": "phone", "pos": [9.75, 2.5, 1.25], "rotX": -50, "rotY": 40, "scale": 0.45, "time": "02:40"},
           {"type": "piggy", "pos": [10.4, 1.2, 3.6], "rotY": -120, "scale": 0.8}])
night_back(80, "71_two_months", cam([5.6, 26.0, -1.8], [5.6, 0.0, -2.4], 0.1), fog=1.0, coin=False,
           house={"backDoor": 0.25, "kitchenLit": True}, shadow={"focus": [6, 0, -2], "extent": 30},
           actors=[actor("dad", DRIVER, 0, [("sitEat", 0)], [(0, "worried")], y=-0.4), actor("kid", (8.6, -1.6), 260, faces=[(0, "worried")])])
night_back(81, "72_two_people", cam([5.6, 15.0, -2.6], [5.6, 0.0, -3.0], 0.12), fog=1.0, coin=False,
           house={"backDoor": 0.25, "kitchenLit": True}, shadow={"focus": [6, 0, -2], "extent": 30},
           actors=[actor("dad", DRIVER, 0, [("sitEat", 0)], [(0, "worried")], y=-0.4), actor("kid", (8.6, -1.6), 260, faces=[(0, "worried")])])
night_back(82, "73_either_side", cam([-1.0, 9.0, -14.0], [6.0, 2.4, -3.2], 0.1), fog=1.0, coin=False,
           house={"backDoor": 0.25, "kitchenLit": True},
           actors=[actor("dad", DRIVER, 0, [("sitEat", 0)], [(0, "worried")], y=-0.4), actor("kid", (8.6, -1.6), 260, faces=[(0, "worried")])])

# ---------------------------------------------------------------- the rider's order (83-91)
night_back(83, "74_next_night", cam([-3.5, 7.0, 32.0], [3.0, 2.0, -5.0], 0.1), coin=False, shadow={"focus": [3, 0, 0], "extent": 50})
insert(84, "75_no_orders", {**PHONE, "mode": "empty", "time": "03:00"}, dist=2.7)
night_back(85, "76_orders_himself", face_cam(RIDER_HEAD(-0.4, 1.0), 205, 7.8), coin=False,
           actors=[actor("rider", (-0.4, 1.0), 205, [("holdOut", 2)], [(0, "dotSmile")], look=[0.0, 0.04])],
           vfx=[{"type": "phone", "pos": [-0.9, 3.0, -0.2], "rotX": -55, "rotY": 25, "scale": 0.5, "button": "สั่งเลย"}])
night_back(86, "77_one_bowl", cam([-1.6, 5.6, 4.8], [-1.6, 4.4, 1.9], 0.18), carOn=False,
           vfx=[BIKE_AT_DROP, {"type": "jokBag", "pos": [-1.6, 4.0, 1.9], "rotY": -10}])
night_back(87, "78_to_the_car", cam([-3.2, 5.0, 2.8], [1.6, 3.4, -1.4], 0.12), coin=False, bag=True,
           actors=[actor("rider", (0.6, -1.4), 90, [("reachForward", 2)], [(0, "dotSmile")])])
night_back(88, "79_on_the_bag", cam([0.9, 3.6, -0.1], [2.4, 3.0, -1.4], 0.18), coin=False, bag=True,
           vfx=[{"type": "note", "pos": [2.0, 3.0, -0.95], "text": "", "upright": True, "w": 0.6, "rotY": 20}])
night_back(89, "80_one_line", face_cam(RIDER_HEAD(0.6, -1.4), 250, 7.8), coin=False, bag=True,
           actors=[actor("rider", (0.6, -1.4), 90, [("reachForward", 0)], [(0, "mouthSmall")], look=[0.02, 0.05])])
insert(90, "81_your_son", {"type": "note", "text": "ลูกคุณสั่งให้ทุกคืน", "adult": True, "upright": True, "w": 1.6},
       dist=2.3, height=3.8, tilt=0, push=0.16)
insert(91, "82_from_night_one", {"type": "note", "text": "ลูกคุณสั่งให้ทุกคืน\nตั้งแต่คืนแรก", "adult": True, "upright": True, "w": 1.6},
       dist=1.9, height=3.6, tilt=0, push=0.12)

# ---------------------------------------------------------------- the car is gone (92-94)
night_back(92, "83_next_night", cam([-4.2, 4.2, 4.5], [0.5, 3.6, 14.0], 0.14), carOn=False,
           actors=[actor("rider", (0.5, 14.0), 180, [("ride", 0)], [(0, "neutralTalk")])],
           vfx=[{"type": "motorbike", "pos": [0.5, 0, 14.0], "rotY": 180, "light": True}])
night_back(93, "84_rides_past", cam([-3.0, 4.6, -9.0], [0.5, 3.6, 2.0], 0.1), carOn=False,
           actors=[actor("rider", (0.5, 2.0), 180, [("ride", 0)], [(0, "worried")], look=[0.04, 0.0])],
           vfx=[{"type": "motorbike", "pos": [0.5, 0, 2.0], "rotY": 180, "light": True}])
night_back(94, "85_car_gone", cam([-2.5, 4.2, 9.0], [4.0, 1.4, -5.0], 0.12), carOn=False)

# ---------------------------------------------------------------- a week later (95-111)
front(95, "86_week_later", cam([-4.0, 12.0, 24.0], [9.0, 3.0, -1.0], 0.1), look="DUSK_SOI")
insert(96, "87_order_same_house", {**PHONE, "time": "19:00", "items": ["โจ๊กหมู x3", "ใส่ไข่ทุกถ้วย"], "price": "เก็บเงินปลายทาง ฿135",
                                    "noteText": "กดกริ่งได้เลยครับ"}, dist=2.7, look="DUSK_SOI", mode="front")
insert(97, "88_seven_pm", {**PHONE, "mode": "clock", "time": "19:00", "date": "หนึ่งอาทิตย์ต่อมา"}, dist=2.9, look="DUSK_SOI", mode="front")
front(98, "89_three_bowls", cam([4.4, 3.4, 6.2], [5.6, 2.6, 4.0], 0.16),
      vfx=[{"type": "motorbike", "pos": [5.6, 0, 6.6], "rotY": 180},
           {"type": "jokBag", "pos": [5.0, 1.9, 4.5], "rotY": 10}, {"type": "jokBag", "pos": [6.2, 1.9, 4.4], "rotY": -15},
           {"type": "jokBag", "pos": [5.6, 1.9, 3.6], "rotY": 5}])
shots.append({**shots[-3], "id": "90_adult_hand", "cue": 99,
              "camera": cam([-0.9, 3.25, 25.3], [-1.0, 3.25, 24.0], 0.12)})
insert(100, "91_ring_the_bell", {"type": "note", "text": "กดกริ่งได้เลยครับ", "adult": True, "upright": True, "w": 1.6},
       dist=2.2, height=3.8, tilt=0, push=0.16, look="DUSK_SOI", mode="front")
front(101, "92_i_press", cam([4.0, 3.6, 6.2], [7.0, 2.4, 3.3], 0.2),
      actors=[actor("rider", (6.2, 3.6), 90, [("reachForward", 2)], [(0, "nervous")])])
front(102, "93_dad_opens", cam([2.2, 5.0, 1.0], [10.0, 4.2, 0.0], 0.12),
      actors=[actor("dadHome", (9.8, 0.0), -90, [("walk", 0)], [(0, "dotSmile")], path=[{"f": 0, "pos": [10.4, 0.0]}, {"f": 30, "pos": [9.0, 0.6]}])])
front(103, "94_no_tie", face_cam([9.0, 4.7, 0.6], 265, 7.8),
      actors=[actor("dadHome", (9.0, 0.6), -95, faces=[(0, "dotSmile")])])
front(104, "95_same_kid", cam([2.6, 4.4, 4.4], [9.8, 3.6, 1.0], 0.12),
      actors=[actor("dadHome", (9.0, 0.6), -95, faces=[(0, "dotSmile")]),
              actor("kid", (10.2, 2.4), -110, [("wave", 8)], [(0, "bigHappy")])])
front(105, "96_mom_red_eyes", face_cam([10.3, 4.7, -1.8], 280, 7.8),
      actors=[actor("mom", (10.3, -1.8), -80, faces=[(0, "happyArcs")], look=[0.0, 0.02]),
              actor("dadHome", (9.0, 0.6), -95, faces=[(0, "dotSmile")])])
front(106, "97_five_coins", cam([5.0, 3.4, 5.8], [5.6, 2.1, 4.6], 0.2),
      vfx=[{"type": "note", "pos": [5.6, 2.0, 4.6], "text": "ขอบคุณมากครับ", "adult": True, "w": 1.4},
           {"type": "coins", "pos": [5.6, 2.03, 4.3], "count": 5},
           {"type": "motorbike", "pos": [5.6, 0, 6.6], "rotY": 180}])
insert(107, "98_under_the_note", {"type": "note", "text": "ขอบคุณมากครับ", "adult": True, "upright": True, "w": 1.6},
       dist=2.3, height=3.8, tilt=0, push=0.1, look="DUSK_SOI", mode="front")
insert(109, "99_kid_line", {"type": "note", "text": "ขอบคุณมากครับ", "adult": True, "childText": "ขอบคุณครับ\nพี่ไรเดอ", "upright": True, "w": 1.6},
       dist=2.1, height=3.6, tilt=0, push=0.14, look="DUSK_SOI", mode="front")
front(111, "100_misspelt_again", face_cam([6.2, 4.7, 4.0], 230, 7.8, push=0.08),
      actors=[actor("rider", (6.2, 4.0), 230, [("holdOut", 2)], [(0, "dotSmile"), (24, "laugh")])],
      vfx=[{"type": "note", "pos": [5.2, 3.0, 3.1], "text": "ขอบคุณมากครับ", "adult": True, "childText": "ขอบคุณครับ\nพี่ไรเดอ",
            "upright": True, "w": 0.9, "rotY": 230 - 180, "rotX": -25}])

# ================================================================ fixes after storyboard pass 1
def by(sid):
    return next(x for x in shots if x["id"] == sid)

def setc(sid, pos, target, push=0.1, **kw):
    by(sid)["camera"] = {**cam(pos, target, push), **kw}

NOTE_DIST = 3.6
for x in shots:                                   # notes were cropped: back the camera off so the whole sheet fits
    v = x["vfx"]
    if len(v) == 1 and v[0]["type"] == "note" and x["actors"] == [] and v[0].get("upright"):
        o = v[0]["pos"]; k = x["camera"]["keys"]
        k[0]["pos"] = [o[0] + 0.15, o[1] + 0.1, o[2] + NOTE_DIST]
        k[1]["pos"] = [o[0] + 0.14, o[1] + 0.1, o[2] + NOTE_DIST * 0.88]

# 07: the bell -> a tight push on the misspelt word
by("07_bell").update({k: by("06_note")[k] for k in ("set", "look", "setParams", "vfx")})
setc("07_bell", [-1.45, 4.05, 25.6], [-1.45, 4.05, 24.0], 0.2)

setc("02_bag_on_box", [-0.4, 6.6, 7.4], [-1.6, 4.0, 1.9], 0.12)
setc("77_one_bowl", [-2.8, 6.4, 7.0], [-1.6, 4.0, 1.9], 0.14)
setc("14_never_moves", [-3.2, 1.3, -0.6], [3.5, 1.6, -5.0], 0.12)
setc("15_two_glass", [-4.5, 4.4, -1.0], [3.0, 3.6, -5.2], 0.1)
setc("16_misted", [-2.4, 4.2, -3.0], [2.5, 3.6, -5.0], 0.16)
setc("18_money_bag", [-1.6, 3.0, -1.0], [1.15, 2.4, -3.05], 0.16)
setc("19_tied_mirror", [-1.4, 3.8, -4.2], [1.15, 2.7, -3.05], 0.14)
for sid in ("20_all_coins", "31_short"):
    setc(sid, [-0.7, 2.7, -1.9], [1.15, 2.3, -3.05], 0.16)
by("23_ghost").pop("lookOverrides", None)
setc("23_ghost", [-3.0, 2.2, 2.5], [4.0, 3.0, -5.0], 0.2, roll=12)
setc("25_kicked_out", [-1.5, 5.6, 6.5], [9.3, 3.6, 0.6], 0.1)
for sid, cpos in (("27_just_drop", [2.0, 5.0, 6.0]), ("38_drop_again", [3.6, 5.2, 4.0]), ("78_to_the_car", [1.0, 5.4, 6.4])):
    setc(sid, cpos, [1.3, 3.6, -1.4], 0.12)
    by(sid)["actors"][0]["yaw"] = 60
by("30_one_night")["actors"][0].update({"yaw": 170, "look": [0.045, 0.03]})
by("30_one_night")["camera"] = face_cam(RIDER_HEAD(0.0, -1.9), 200, 7.8)
setc("32_note_attached", [-0.9, 3.0, -1.6], [1.0, 2.1, -3.0], 0.14)
setc("35_piggy", [7.4, 3.0, 6.6], [10.4, 1.7, 2.4], 0.14)
setc("37_that_night", [-3.0, 4.6, 9.5], [-1.6, 3.6, 18.0], 0.12)
setc("40_lights_off", [-2.7, 3.5, 21.0], [-2.0, 3.0, 23.8], 0.16)
setc("41_waits", [-4.6, 7.2, 32.5], [3.0, 2.6, -4.0], 0.1)

# dad stands clear of the open door (the door sweeps out to about (-0.5, -3.75))
DAD = (0.0, -2.0)
by("44_man_out")["actors"][0].update({"pos": [0.9, -2.9], "path": [{"f": 0, "pos": [0.9, -2.9]}, {"f": 34, "pos": list(DAD)}], "yaw": "cam"})
setc("44_man_out", [-4.0, 4.8, 3.5], [0.3, 3.8, -2.3], 0.12)
for sid, cpos, tgt in (("45_shirt", [-2.4, 4.2, 1.8], [0.0, 3.5, -2.0]), ("46_tie", [-1.0, 3.9, 0.3], [0.0, 3.5, -2.0])):
    by(sid)["actors"][0].update({"pos": list(DAD), "yaw": "cam"})
    setc(sid, cpos, tgt, 0.16)
for sid in ("48_takes_jok", "49_looks_around"):
    by(sid)["actors"][0]["pos"] = [0.6, -0.6]
by("48_takes_jok")["actors"][0]["yaw"] = 112
setc("48_takes_jok", [0.6, 5.0, 6.6], [1.4, 3.6, -1.0], 0.12)
by("49_looks_around")["camera"] = face_cam([0.6, 4.7, -0.6], 300, 7.8)
by("49_looks_around")["actors"][0]["yaw"] = 300

# the kid: softer door light, faces in frame
setc("52_small_boy", [2.6, 3.8, 5.6], [6.3, 3.3, 0.4], 0.12)
by("52_small_boy")["actors"][0]["yaw"] = "cam"
setc("53_pyjamas", [1.6, 3.8, 5.4], [6.0, 2.6, 0.3], 0.12)
by("53_pyjamas")["actors"][0]["yaw"] = "cam"
setc("54_sneaks_out", [0.4, 4.2, 7.0], [5.4, 2.4, 1.0], 0.1)
setc("55_not_for_dad", [-1.5, 5.6, 7.0], [4.0, 2.6, -2.0], 0.1)
setc("57_gone", [0.0, 5.0, 3.2], [3.0, 2.4, -1.4], 0.14)

setc("63_morning_tie", [-2.0, 6.0, 9.0], [9.0, 3.6, 0.0], 0.1)
by("64_night_shift")["actors"][0].update({"pos": [7.4, 2.2], "yaw": "cam"})
setc("64_night_shift", [3.6, 5.0, 8.0], [9.0, 3.8, 0.6], 0.1)
by("65_sleeps_in_car").update({"vfx": [car(0.3, doorOpen=1)]})
setc("65_sleeps_in_car", [-5.5, 4.6, -5.6], [2.8, 3.5, -4.7], 0.12)
setc("66_ten_metres", [-8.0, 16.0, 14.0], [9.0, 1.0, -3.0], 0.1)
setc("69_dad_doesnt_know", [-4.6, 4.4, -2.4], [2.8, 3.5, -4.7], 0.12)
by("70_who_ordered").update({"vfx": [{"type": "piggy", "pos": [10.4, 1.2, 2.4], "rotY": -110}]})
by("70_who_ordered")["actors"][0].update({"pos": [9.6, 1.0], "yaw": "cam", "clips": [], "look": [0.04, 0.02]})
setc("70_who_ordered", [5.4, 3.8, 5.2], [9.8, 2.8, 1.6], 0.14)
# two months / two people / either side of the wall: no top-down (the car roof hides him)
by("71_two_months")["vfx"] = [car(0.2, doorOpen=1)]
by("71_two_months")["actors"] = [actor("dad", DRIVER, 0, [("sitEat", 0)], [(0, "worried")], y=-0.4)]
setc("71_two_months", [-7.0, 6.0, -7.0], [2.8, 3.4, -4.7], 0.1)
by("72_two_people")["actors"] = [actor("kid", (8.4, -0.2), "cam", faces=[(0, "worried")], look=[-0.04, 0.0])]
by("72_two_people")["setParams"]["house"]["backDoor"] = 0.7
setc("72_two_people", [4.6, 3.8, 3.6], [8.2, 3.2, -0.2], 0.12)
by("73_either_side")["setParams"]["house"]["backDoor"] = 0.7
by("73_either_side")["vfx"] = [car(0.2, doorOpen=1)]
setc("73_either_side", [-5.0, 12.0, 9.0], [6.5, 1.5, -2.5], 0.1)

by("79_on_the_bag")["vfx"] = [{"type": "note", "pos": [2.05, 3.05, -0.95], "text": "ลูกคุณสั่งให้ทุกคืน", "adult": True, "upright": True, "w": 0.7, "rotY": 20}]
setc("79_on_the_bag", [0.9, 4.0, 1.6], [2.3, 3.0, -1.2], 0.16)
by("80_one_line")["actors"][0].update({"yaw": 200, "clips": [], "look": [0.0, 0.05]})
by("80_one_line")["camera"] = face_cam(RIDER_HEAD(0.6, -1.4), 200, 7.8)

BOX_TOP = 4.0
by("89_three_bowls")["vfx"] = [{"type": "motorbike", "pos": [5.6, 0, 6.6], "rotY": 180}] + [
    {"type": "jokBag", "pos": [5.6 + dx, BOX_TOP, 8.15], "rotY": r, "scale": 0.6} for dx, r in ((-0.68, 12), (0, -8), (0.68, 4))]
setc("89_three_bowls", [3.6, 6.4, 3.4], [5.6, 4.3, 8.1], 0.14)
by("92_i_press")["actors"][0]["yaw"] = 80
setc("92_i_press", [4.6, 3.6, 0.2], [7.1, 2.2, 3.3], 0.16)
setc("95_same_kid", [2.8, 4.6, 6.0], [9.8, 3.4, 1.6], 0.12)
by("97_five_coins")["vfx"] = [{"type": "motorbike", "pos": [5.6, 0, 6.6], "rotY": 180},
    {"type": "note", "pos": [5.6, BOX_TOP + 0.01, 8.15], "text": "ขอบคุณมากครับ", "adult": True, "w": 1.4},
    {"type": "coins", "pos": [5.6, BOX_TOP + 0.03, 7.75], "count": 5}]
setc("97_five_coins", [5.6, 6.8, 10.4], [5.6, 4.0, 8.15], 0.16)

# ================================================================ fixes after storyboard pass 2
OVER_BONNET = [4.6, 5.2, 2.8]
for sid, tgt in (("27_just_drop", [1.0, 4.0, -1.4]), ("38_drop_again", [1.0, 4.2, -1.2]), ("78_to_the_car", [1.0, 3.9, -1.5]), ("48_takes_jok", [0.8, 4.0, -0.8])):
    setc(sid, OVER_BONNET, tgt, 0.12)
    by(sid)["actors"][0]["yaw"] = 60
setc("12_one_car", [-6.0, 3.6, 9.0], [4.0, 2.2, -5.0], 0.12)
setc("14_never_moves", [-2.0, 1.2, 6.0], [3.0, 1.2, -2.0], 0.14)
setc("15_two_glass", [-3.5, 5.5, 4.5], [3.5, 3.6, -4.0], 0.12)
setc("16_misted", [-4.0, 4.4, -3.4], [2.6, 3.8, -5.0], 0.14)
setc("55_not_for_dad", [-2.5, 4.6, 9.0], [4.6, 2.6, 0.0], 0.1)
for sid, cpos in (("65_sleeps_in_car", [2.0, 4.6, 4.0]), ("69_dad_doesnt_know", [3.6, 4.4, 3.5]), ("71_two_months", [5.0, 5.0, 4.0])):
    by(sid)["vfx"] = [car(0.0, doorOpen=0)]
    setc(sid, cpos, [2.8, 3.4, -4.7], 0.1)
setc("66_ten_metres", [-14.0, 22.0, 22.0], [10.0, 1.0, -3.0], 0.1)
setc("92_i_press", [11.2, 4.4, 7.2], [6.6, 3.4, 3.4], 0.12)
by("92_i_press")["actors"][0]["yaw"] = 80
setc("97_five_coins", [5.6, 7.6, 13.4], [5.6, 4.0, 8.0], 0.14)

# ================================================================ fixes after storyboard pass 3
by("57_gone")["actors"] = [actor("kid", (4.6, 1.5), 200, faces=[(0, "worried")], look=[0.0, 0.05])]
setc("57_gone", [5.6, 6.4, 5.0], [3.0, 2.4, -1.4], 0.12)
by("65_sleeps_in_car")["actors"][0]["faces"] = [{"f": 0, "v": "deadpan"}]
by("79_on_the_bag")["vfx"][0]["w"] = 0.9
setc("79_on_the_bag", [1.5, 3.5, 0.6], [2.05, 3.05, -0.95], 0.14)
k = by("25_kicked_out")["actors"]
k[0]["pos"] = [10.3, -0.8]
k[1].update({"pos": [8.6, 2.0], "path": [{"f": 0, "pos": [8.6, 2.0]}, {"f": 50, "pos": [6.4, 3.8]}]})
setc("25_kicked_out", [-3.0, 6.0, 8.0], [8.8, 3.6, 0.8], 0.1)

# ================================================================ sound (sfx/usage.md)
SFX = {
    "00_clock": [{"type": "pop_soft_in", "at": 0}],
    "01_order": [{"type": "bell_pop", "at": 0}],
    "06_note": [{"type": "pop_c", "at": 0}],
    "07_bell": [{"type": "pop_b", "at": 0}],
    "09_rides": [{"type": "whoosh_air", "at": 0, "gain": -3}],
    "12_one_car": [{"type": "pop_soft", "at": 0}],
    "15_two_glass": [{"type": "pop_c", "at": 0}],
    "17_three_mirror": [{"type": "pop_b", "at": 0}],
    "20_all_coins": [{"type": "money", "at": 0}],
    "28_one_month": [{"type": "clock_tick", "at": 0, "dur": 2.7, "gain": -5}],
    "31_short": [{"type": "click", "at": 0}],
    "33_sorry": [{"type": "pop_soft_in", "at": 0}],
    "35_piggy": [{"type": "pop_c", "at": 0}],
    "40_lights_off": [{"type": "click", "at": 0}],
    "41_waits": [{"type": "clock_tick", "at": 0, "dur": "shot", "gain": -6}],
    "42_0310": [{"type": "pop_soft", "at": 0}],
    "43_door_opens": [{"type": "riser", "at": 0, "lead": 1.84, "gain": -3}, {"type": "click", "at": 4}],
    "47_badge": [{"type": "camera_shutter", "at": 0}],
    "51_back_door": [{"type": "click", "at": 6, "gain": -3}],
    "58_smiles": [{"type": "pop_soft_in", "at": 0}],
    "60_understood": [{"type": "camera_shutter", "at": 0}],
    "63_morning_tie": [{"type": "transition", "at": 0}],
    "65_sleeps_in_car": [{"type": "transition", "at": 0, "gain": -3}],
    "74_next_night": [{"type": "transition", "at": 0}],
    "75_no_orders": [{"type": "pop_c", "at": 0}],
    "76_orders_himself": [{"type": "click", "at": 4}],
    "86_week_later": [{"type": "transition", "at": 0}],
    "87_order_same_house": [{"type": "bell_pop", "at": 0}],
    "92_i_press": [{"type": "bell_pop", "at": 5}],
    "97_five_coins": [{"type": "money", "at": 0}],
    "99_kid_line": [{"type": "pop_soft_in", "at": 0}],
    "100_misspelt_again": [{"type": "pop_b", "at": 0}],
}
for sid, v in SFX.items():
    by(sid)["sfx"] = v

# characters marked yaw "cam" turn to face the camera's first position
for x in shots:
    c = x["camera"]["keys"][0]["pos"]
    for a in x["actors"]:
        if a.get("yaw") == "cam":
            a["yaw"] = round(math.degrees(math.atan2(c[0] - a["pos"][0], c[2] - a["pos"][1])))

story = {"audio": "audio/order3am_mix.wav", "width": 1080, "height": 1920, "names": [], "sfx": [], "shots": shots}
json.dump(story, open(os.path.join(HERE, "story.json"), "w"), ensure_ascii=False, indent=1)
print(len(shots), "shots")
