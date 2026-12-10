// Props for the street stories: vehicles and small objects, placed per shot through `vfx`.
// Every prop takes `pos` [x, y, z], `rotY` (degrees, 0 = its front faces +Z) and `scale`. All are static
// apart from what their params set, so they follow the engine's one rule (a frame is a function of its number).
import * as THREE from "three";
import { makeCanvas, toTexture } from "../tex/textures";
import { vfx, type Vfx } from "./index";

const std = (color: string, o: THREE.MeshStandardMaterialParameters = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.75, ...o });
const box = (g: THREE.Object3D, size: [number, number, number], pos: [number, number, number], mat: THREE.Material | THREE.Material[]) => {
  const m = new THREE.Mesh(new THREE.BoxGeometry(...size), mat);
  m.position.set(...pos); m.castShadow = true; m.receiveShadow = true;
  g.add(m);
  return m;
};
const cyl = (g: THREE.Object3D, r: number, h: number, pos: [number, number, number], mat: THREE.Material, rot: [number, number, number] = [0, 0, 0], seg = 20) => {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, seg), mat);
  m.position.set(...pos); m.rotation.set(...rot); m.castShadow = true; m.receiveShadow = true;
  g.add(m);
  return m;
};
const placed = (p: Record<string, any>, build: (g: THREE.Group) => void): Vfx => {
  const g = new THREE.Group(), inner = new THREE.Group();
  g.add(inner);
  build(inner);
  inner.position.set(...((p.pos ?? [0, 0, 0]) as [number, number, number]));
  inner.rotation.y = THREE.MathUtils.degToRad(p.rotY ?? 0);
  inner.rotation.x = THREE.MathUtils.degToRad(p.rotX ?? 0);
  inner.rotation.z = THREE.MathUtils.degToRad(p.rotZ ?? 0);
  inner.scale.setScalar(p.scale ?? 1);
  return { object: g, update: () => {} };
};
const textTexture = (w: number, h: number, draw: (g: CanvasRenderingContext2D) => void) => {
  const { canvas, ctx } = makeCanvas(w, h);
  draw(ctx);
  const t = toTexture(canvas, [1, 1]);
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
};

/** A small family sedan. `color`, `fog` (0..1: the windows misted from inside), `doorOpen` (0..1, the driver's door on the
 *  car's right, which is -X), `lights` (headlights on). Seats are at y 1.6: a seated actor uses `y: -0.4` and the `sit` clip;
 *  the driver's seat is at local x -1.2, z 0.3. */
vfx.add("car", (p) => {
  const v = carProp(p);
  const door = v.object.children[0].userData.door as THREE.Group | undefined;
  if (door && p.doorF1 !== undefined) {
    const a = p.doorFrom ?? 0, b = p.doorTo ?? 1, f0 = p.doorF0 ?? 0, f1 = p.doorF1;
    v.update = (f) => { const u = Math.min(1, Math.max(0, (f - f0) / Math.max(1, f1 - f0))); const e = u * u * (3 - 2 * u); door.rotation.y = THREE.MathUtils.degToRad(70 * (a + (b - a) * e)); };
  }
  return v;
});
const carProp = (p: Record<string, any>) => placed(p, (g) => {
  const body = std(p.color ?? "#8c9196", { roughness: 0.35, metalness: 0.35 }), dark = std("#1c1c1e"), trim = std("#2a2a2c", { roughness: 0.5 });
  const fog = Math.max(0, Math.min(1, p.fog ?? 0));
  const glass = new THREE.MeshStandardMaterial({ color: new THREE.Color("#1e2632").lerp(new THREE.Color("#d6dade"), fog), roughness: 0.15 + fog * 0.75, metalness: 0.2 * (1 - fog), transparent: true, opacity: 0.4 + fog * 0.5, depthWrite: false });
  for (const [x, z] of [[2.25, 3.2], [-2.25, 3.2], [2.25, -3.3], [-2.25, -3.3]]) {
    cyl(g, 0.82, 0.62, [x, 0.82, z], dark, [0, 0, Math.PI / 2]);
    cyl(g, 0.45, 0.66, [x, 0.82, z], std("#b8bcc0", { metalness: 0.7, roughness: 0.3 }), [0, 0, Math.PI / 2], 12);
  }
  box(g, [4.8, 1.6, 2.9], [0, 1.6, 3.6], body);                  // bonnet
  box(g, [4.8, 1.6, 1.9], [0, 1.6, -4.1], body);                 // boot
  box(g, [4.8, 0.35, 5.6], [0, 0.95, -0.5], body);               // floor / sills
  box(g, [5.0, 0.4, 0.4], [0, 1.0, 5.1], trim); box(g, [5.0, 0.4, 0.4], [0, 1.0, -5.1], trim);   // bumpers
  for (const sx of [-1, 1]) {
    box(g, [0.9, 0.35, 0.12], [sx * 1.7, 1.85, 5.06], new THREE.MeshStandardMaterial({ color: "#ddd", emissive: new THREE.Color(p.lights ? "#fff6dc" : "#000"), emissiveIntensity: p.lights ? 3 : 0 }));
    box(g, [0.9, 0.35, 0.12], [sx * 1.7, 1.85, -5.06], new THREE.MeshStandardMaterial({ color: "#6a0a0a", emissive: new THREE.Color("#ff2010"), emissiveIntensity: p.lights ? 2 : 0.15 }));
  }
  box(g, [1.6, 0.5, 0.06], [0, 1.25, -5.32], std("#f4f2ee"));    // plate
  // cabin: roof on four pillars, glass between them
  box(g, [4.5, 0.25, 5.4], [0, 5.05, -0.5], body);
  for (const [x, z] of [[2.15, 2.1], [-2.15, 2.1], [2.15, -3.1], [-2.15, -3.1]]) box(g, [0.25, 2.7, 0.3], [x, 3.7, z], body);
  box(g, [0.18, 2.7, 0.25], [2.15, 3.7, -0.5], body);            // B pillar (left; the right one is part of the door frame)
  const pane = (w: number, h: number, pos: [number, number, number], rotY: number, parent: THREE.Object3D = g) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), glass); m.position.set(...pos); m.rotation.y = rotY; m.renderOrder = 2; parent.add(m);
  };
  pane(4.1, 2.6, [0, 3.7, 2.15], 0); pane(4.1, 2.6, [0, 3.7, -3.15], Math.PI);
  pane(5.0, 2.6, [2.3, 3.7, -0.5], Math.PI / 2);
  pane(2.4, 2.6, [-2.3, 3.7, -1.8], -Math.PI / 2);                // right rear window
  box(g, [0.25, 1.4, 2.6], [-2.3, 1.75, -1.8], body);             // right rear door
  box(g, [0.25, 1.4, 5.2], [2.3, 1.75, -0.5], body);              // left doors
  // the driver's door: hinged at its front edge
  for (const sx of [-1, 1]) { box(g, [0.5, 0.12, 0.12], [sx * 2.55, 2.9, 1.95], body); box(g, [0.18, 0.45, 0.7], [sx * 2.85, 2.95, 1.95], body); }  // side mirrors
  const hinge = new THREE.Group(); hinge.position.set(-2.3, 0, 2.05); g.add(hinge);
  box(hinge, [0.25, 1.4, 2.5], [0, 1.75, -1.25], body);
  box(hinge, [0.2, 0.1, 0.5], [-0.15, 2.1, -1.9], trim);          // handle
  pane(2.4, 2.6, [0, 3.7, -1.25], -Math.PI / 2, hinge);
  hinge.rotation.y = THREE.MathUtils.degToRad(70 * (p.doorOpen ?? 0));
  g.userData.door = hinge;
  // inside: two front seats, a bench, a dashboard
  const seat = std("#3a3430");
  for (const x of [-1.2, 1.2]) { box(g, [1.6, 0.5, 1.6], [x, 1.35, 0.3], seat); box(g, [1.6, 2.2, 0.4], [x, 2.6, -0.6], seat); }
  box(g, [4.2, 0.5, 1.6], [0, 1.35, -2.3], seat); box(g, [4.2, 2.0, 0.4], [0, 2.5, -3.0], seat);
  box(g, [4.2, 0.9, 0.8], [0, 2.4, 1.9], std("#2a2624"));        // dashboard
  cyl(g, 0.55, 0.12, [-1.2, 2.8, 1.45], std("#1a1a1a"), [Math.PI / 2.6, 0, 0]);  // steering wheel
});

/** A step-through scooter with a delivery box on the rack. `color` (body), `boxColor`, `light` (headlight on).
 *  The rider sits at local z -0.3 with feet on the ground plane (`y: 0`) and the `ride` clip. */
vfx.add("motorbike", (p) => placed(p, (g) => {
  const body = std(p.color ?? "#c8302a", { roughness: 0.4, metalness: 0.2 }), dark = std("#161618"), metal = std("#9a9ea2", { metalness: 0.7, roughness: 0.35 });
  for (const z of [1.9, -1.9]) { cyl(g, 0.72, 0.36, [0, 0.72, z], dark, [0, 0, Math.PI / 2]); cyl(g, 0.36, 0.4, [0, 0.72, z], metal, [0, 0, Math.PI / 2], 12); }
  box(g, [1.0, 0.5, 2.6], [0, 1.0, 0.1], dark);                  // floorboard
  box(g, [1.2, 1.0, 1.9], [0, 1.45, -0.9], body);                // rear body under the seat
  box(g, [1.0, 0.3, 1.9], [0, 2.05, -0.6], std("#1a1a1a", { roughness: 0.6 }));  // seat
  box(g, [1.0, 2.2, 0.7], [0, 2.0, 1.55], body);                 // front leg shield
  box(g, [2.0, 0.16, 0.16], [0, 3.15, 1.75], metal);             // handlebar
  box(g, [0.7, 0.45, 0.5], [0, 3.05, 1.95], body);               // headlight cowl
  box(g, [0.45, 0.3, 0.08], [0, 3.0, 2.22], new THREE.MeshStandardMaterial({ color: "#eee", emissive: new THREE.Color(p.light ? "#fff6dc" : "#000"), emissiveIntensity: p.light ? 1.1 : 0 }));
  box(g, [0.3, 0.16, 0.06], [0, 1.6, -1.86], new THREE.MeshStandardMaterial({ color: "#6a0a0a", emissive: new THREE.Color("#ff2010"), emissiveIntensity: 1.2 }));
  cyl(g, 0.12, 1.4, [0.45, 2.3, 1.75], metal, [0.35, 0, 0], 8);    // forks
  cyl(g, 0.12, 1.4, [-0.45, 2.3, 1.75], metal, [0.35, 0, 0], 8);
  // delivery box: a cube with a plain bowl-and-steam emblem (no brand)
  const bc = p.boxColor ?? "#1f8a7a";
  const emblem = textTexture(256, 256, (c) => {
    c.fillStyle = bc; c.fillRect(0, 0, 256, 256);
    c.fillStyle = "rgba(255,255,255,0.9)";
    c.beginPath(); c.moveTo(56, 130); c.lineTo(200, 130); c.arc(128, 130, 72, 0, Math.PI); c.closePath(); c.fill();
    c.strokeStyle = "rgba(255,255,255,0.9)"; c.lineWidth = 10; c.lineCap = "round";
    for (const x of [100, 128, 156]) { c.beginPath(); c.moveTo(x, 110); c.bezierCurveTo(x - 14, 90, x + 14, 76, x, 56); c.stroke(); }
  });
  const side = std("#ffffff", { map: emblem }), plain = std(bc);
  box(g, [1.9, 1.7, 1.7], [0, 3.05, -1.55], [side, side, plain, plain, side, side]);
  box(g, [2.0, 0.12, 1.8], [0, 3.95, -1.55], std("#f4f2ee"));
}));

/** A takeaway bag of rice porridge: thin white plastic, a foam bowl inside, handles tied. */
vfx.add("jokBag", (p) => placed(p, (g) => {
  const plastic = new THREE.MeshStandardMaterial({ color: "#f4f4f0", roughness: 0.45, transparent: true, opacity: 0.72 });
  box(g, [1.2, 1.1, 0.8], [0, 0.55, 0], plastic);
  cyl(g, 0.5, 0.55, [0, 0.3, 0], std("#ffffff"));
  const handle = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.06, 6, 12, Math.PI), plastic);
  handle.position.set(0, 1.1, 0); g.add(handle);
  box(g, [0.28, 0.2, 0.28], [0, 1.38, 0], plastic);              // the knot
}));

/** A small clear bag of one-baht coins, tied with a string (`hang`: a string up to a mirror above). `short` empties it a little. */
vfx.add("coinBag", (p) => placed(p, (g) => {
  const plastic = new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.3, transparent: true, opacity: 0.35, depthWrite: false });
  box(g, [0.6, 0.7, 0.4], [0, 0.35, 0], plastic);
  const coin = std("#e4e6ea", { metalness: 0.25, roughness: 0.35 });
  const n = p.short ? 9 : 16;
  for (let i = 0; i < n; i++) cyl(g, 0.11, 0.03, [((i * 37) % 5 - 2) * 0.1, 0.06 + Math.floor(i / 5) * 0.08, ((i * 13) % 3 - 1) * 0.1], coin, [((i * 7) % 5) * 0.2, 0, ((i * 11) % 7) * 0.15], 14);
  if (p.hang) cyl(g, 0.015, p.hang, [0, 0.7 + p.hang / 2, 0], std("#d8d0c0"), [0, 0, 0], 4);
}));

/** A piece of notebook paper with a child's handwriting (`text`, lines split on "\n"; `ink`). Lies flat unless `upright`. */
vfx.add("note", (p) => placed(p, (g) => {
  const lines = String(p.text ?? "").split("\n"), W = 1024, H = 720;
  const tex = textTexture(W, H, (c) => {
    c.fillStyle = "#fbf8ef"; c.fillRect(0, 0, W, H);
    c.strokeStyle = "rgba(90,130,200,0.35)"; c.lineWidth = 3; for (let y = 120; y < H; y += 90) { c.beginPath(); c.moveTo(0, y); c.lineTo(W, y); c.stroke(); }
    c.strokeStyle = "rgba(220,80,80,0.4)"; c.beginPath(); c.moveTo(90, 0); c.lineTo(90, H); c.stroke();
    c.fillStyle = p.ink ?? "#1f3a8a"; c.textBaseline = "alphabetic";
    // the writing fills the sheet: font sized so the longest line spans ~78% of it, the block centred vertically
    const fam = p.adult ? "Kanit" : "Sriracha", wt = p.adult ? "600 " : "", kid = p.childText ? String(p.childText).split("\n") : [];
    const all = lines.length + kid.length;
    c.font = `${wt}100px ${fam}, sans-serif`;
    let widest = Math.max(1, ...lines.map((l) => c.measureText(l).width));
    c.font = "100px Sriracha, sans-serif";
    widest = Math.max(widest, ...kid.map((l) => c.measureText(l).width));
    const size = Math.min(200, (100 * 800) / widest, H / (all * 1.38 + 0.3)), step = size * 1.38;
    const y0 = (H - all * step) / 2 + size * 1.0;
    c.font = `${wt}${size}px ${fam}, sans-serif`;
    lines.forEach((l, i) => {
      c.save(); c.translate(130, y0 + i * step); c.rotate(p.adult ? 0 : (i % 2 ? 0.02 : -0.025)); c.fillText(l, 0, 0); c.restore();
    });
    if (kid.length) {                                                  // a child's line added underneath
      c.fillStyle = p.childInk ?? "#c0262d"; c.font = `${size}px Sriracha, sans-serif`;
      kid.forEach((l, i) => { c.save(); c.translate(140, y0 + (lines.length + i) * step); c.rotate(-0.03); c.fillText(l, 0, 0); c.restore(); });
    }
  });
  const w = p.w ?? 1.4, m = new THREE.Mesh(new THREE.PlaneGeometry(w, (w * H) / W), std("#ffffff", { map: tex, roughness: 0.9, side: THREE.DoubleSide }));
  if (!p.upright) m.rotation.x = -Math.PI / 2;
  m.castShadow = true; m.receiveShadow = true;
  g.add(m);
}));

/** A phone showing a delivery-app order card (no brand). `time`, `items` (lines), `noteText`, `price`, `header`, `button`. */
vfx.add("phone", (p) => placed(p, (g) => {
  const W = 540, H = 1080, accent = p.accent ?? "#1f8a7a";
  const tex = textTexture(W, H, (c) => {
    c.fillStyle = "#f3f4f6"; c.fillRect(0, 0, W, H);
    c.fillStyle = "#111"; c.font = "600 30px Kanit"; c.textAlign = "left"; c.fillText(p.time ?? "03:00", 36, 52);
    c.textAlign = "right"; c.fillText("▮▮▮ 18%", W - 36, 52);
    if (p.mode === "clock") {                                         // lock screen: the time, big
      c.fillStyle = "#0e1424"; c.fillRect(0, 0, W, H);
      c.fillStyle = "#fff"; c.textAlign = "center"; c.font = "600 190px Kanit"; c.fillText(p.time ?? "03:10", W / 2, 420);
      c.font = "400 40px Kanit"; c.fillStyle = "#b8c0d0"; c.fillText(p.date ?? "วันอังคาร", W / 2, 500);
      return;
    }
    if (p.mode === "empty") {                                          // no orders tonight
      c.fillStyle = "#9aa0a8"; c.fillRect(0, 80, W, 150);
      c.fillStyle = "#fff"; c.textAlign = "left"; c.font = "800 58px Kanit"; c.fillText(p.header ?? "ไม่มีออเดอร์", 40, 175);
      c.fillStyle = "#9aa0a8"; c.textAlign = "center"; c.font = "400 40px Kanit"; c.fillText("รอออเดอร์ใหม่...", W / 2, 560);
      return;
    }
    c.fillStyle = accent; c.fillRect(0, 80, W, 150);
    c.fillStyle = "#fff"; c.textAlign = "left"; c.font = "800 58px Kanit"; c.fillText(p.header ?? "ออเดอร์ใหม่!", 40, 175);
    const card = (y: number, h: number) => { c.fillStyle = "#fff"; c.beginPath(); c.roundRect(28, y, W - 56, h, 26); c.fill(); };
    card(260, 330);
    c.fillStyle = "#111"; c.font = "800 50px Kanit"; c.fillText((p.items ?? ["โจ๊กหมู x1"])[0], 60, 340);
    c.fillStyle = "#555"; c.font = "400 38px Kanit";
    (p.items ?? ["โจ๊กหมู x1", "ใส่ไข่ · ไม่ใส่ขิง"]).slice(1).forEach((l: string, i: number) => c.fillText(l, 60, 400 + i * 52));
    c.fillStyle = accent; c.font = "600 40px Kanit"; c.fillText(p.price ?? "เก็บเงินปลายทาง ฿45", 60, 545);
    if (p.noteText !== "") {
      card(620, 230);
      c.fillStyle = "#b45309"; c.font = "600 34px Kanit"; c.fillText("หมายเหตุจากลูกค้า", 60, 685);
      c.fillStyle = "#111"; c.font = "600 44px Kanit";
      String(p.noteText ?? "ห้ามกดกิ่ง วางไว้ที่รถ").split("\n").forEach((l, i) => c.fillText(l, 60, 750 + i * 56));
    }
    c.fillStyle = accent; c.beginPath(); c.roundRect(40, 900, W - 80, 120, 60); c.fill();
    c.fillStyle = "#fff"; c.textAlign = "center"; c.font = "800 50px Kanit"; c.fillText(p.button ?? "รับออเดอร์", W / 2, 978);
  });
  box(g, [0.95, 1.9, 0.1], [0, 0, 0], std("#141416", { roughness: 0.3 }));
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.86, 1.72), new THREE.MeshStandardMaterial({ map: tex, emissive: new THREE.Color("#ffffff"), emissiveMap: tex, emissiveIntensity: 0.42, roughness: 0.3 }));
  screen.position.z = 0.051; g.add(screen);
}));

/** A pink pig money box, coin slot on its back. */
vfx.add("piggy", (p) => placed(p, (g) => {
  const pink = std("#f2a0b4", { roughness: 0.4 }), deep = std("#d8708c", { roughness: 0.5 });
  box(g, [1.0, 0.9, 1.4], [0, 0.75, 0], pink);
  box(g, [0.5, 0.36, 0.16], [0, 0.72, 0.77], deep);
  for (const sx of [-1, 1]) {
    box(g, [0.08, 0.1, 0.04], [sx * 0.1, 0.72, 0.86], std("#7a3048"));
    box(g, [0.26, 0.26, 0.1], [sx * 0.34, 1.26, 0.5], deep);
    box(g, [0.12, 0.12, 0.04], [sx * 0.22, 0.95, 0.72], std("#141414"));
    for (const z of [-0.45, 0.45]) box(g, [0.24, 0.3, 0.24], [sx * 0.3, 0.15, z], deep);
  }
  box(g, [0.06, 0.04, 0.4], [0, 1.21, -0.1], std("#3a1a24"));
}));

/** An office ID card on a lanyard that has snapped in two. */
vfx.add("badge", (p) => placed(p, (g) => {
  const tex = textTexture(256, 384, (c) => {
    c.fillStyle = "#ffffff"; c.fillRect(0, 0, 256, 384);
    c.fillStyle = p.accent ?? "#2a4a9a"; c.fillRect(0, 0, 256, 70);
    c.fillStyle = "#cfd4dc"; c.fillRect(58, 96, 140, 150);
    c.fillStyle = "#9aa2ae"; c.beginPath(); c.arc(128, 150, 34, 0, Math.PI * 2); c.fill(); c.fillRect(78, 196, 100, 50);
    c.fillStyle = "#333"; c.font = "600 30px Kanit"; c.textAlign = "center"; c.fillText("พนักงาน", 128, 300);
    c.fillStyle = "#888"; c.fillRect(48, 326, 160, 12); c.fillRect(70, 348, 116, 10);
  });
  const card = new THREE.Mesh(new THREE.PlaneGeometry(0.55, 0.82), std("#ffffff", { map: tex, side: THREE.DoubleSide }));
  card.rotation.x = -Math.PI / 2; card.position.y = 0.01; g.add(card);
  const strap = std(p.accent ?? "#2a4a9a");
  for (const [x, z, ry] of [[0.1, -0.75, 0.3], [-0.35, -1.1, -0.8]] as const) { const s = box(g, [0.08, 0.02, 0.7], [x, 0.01, z], strap); s.rotation.y = ry; }
}));

/** A bowl of rice porridge, steam optional via the steam effect. */
vfx.add("bowl", (p) => placed(p, (g) => {
  cyl(g, 0.5, 0.45, [0, 0.22, 0], std("#ffffff", { roughness: 0.4 }));
  cyl(g, 0.44, 0.04, [0, 0.43, 0], std("#efe2c4"));
  box(g, [0.18, 0.04, 0.18], [0.1, 0.46, 0.05], std("#f2c040"));
  for (let i = 0; i < 6; i++) box(g, [0.06, 0.03, 0.06], [Math.cos(i) * 0.25, 0.46, Math.sin(i * 1.7) * 0.25], std("#4a9a3a"));
}));

/** A few one-baht coins lying in a row (a tip): `count`. */
vfx.add("coins", (p) => placed(p, (g) => {
  const coin = std("#e4e6ea", { metalness: 0.25, roughness: 0.35 });
  const n = p.count ?? 5;
  for (let i = 0; i < n; i++) cyl(g, 0.22, 0.05, [(i - (n - 1) / 2) * 0.5, 0.025 + (i % 2) * 0.01, (i % 2) * 0.12], coin, [0, 0, 0], 20);
}));
