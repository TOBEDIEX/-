// SET — a Thai side street (soi) at night or dusk. The road runs along -Z, x < 0 is the left side.
//   left:  a row of two- and three-storey shophouses: roller shutters, steel window grilles, awnings, air-con boxes,
//          shop signs in Thai, power poles with sagging bundles of cable and sodium street lamps on arms over the road.
//   right: fence walls of houses with trees behind, and "the house" (the family's): seen from the back soi
//          (`house.mode: "back"`: back door in the fence, kitchen window, steel water tank) or from the front
//          (`"front"`: gate, porch, front door with a bell and a porch lamp, spirit house).
// Units are studs (an adult is 5.2 tall); ground is y = 0.
import * as THREE from "three";
import { rng } from "../core/rng";
import { makeCanvas, softDiscTexture, toTexture } from "../tex/textures";
import type { Vfx } from "../vfx";

export type ThaiSoiParams = {
  seed: number;
  /** how far the street is built toward the camera (+z) and away from it (-z) */
  z0: number; z1: number;
  road: { half: number; color: string };
  shophouses: { x: number; unit: number; lit: number; walls: string[] };
  poles: { x: number; step: number; z0: number; lampEvery: number; lampLights: number; lampColor: string; lampIntensity: number; on?: boolean };
  /** backDoorTo / backDoorF0 / backDoorF1: the back door swings from backDoor to backDoorTo between those local frames */
  house: { z: number; mode: "back" | "front"; backDoor: number; backDoorTo?: number; backDoorF0?: number; backDoorF1?: number; kitchenLit: boolean; porchLit: boolean; wall: string; fence: string } | null;
  skyline: boolean;
};

export const THAI_SOI_DEFAULTS: ThaiSoiParams = {
  seed: 31, z0: 40, z1: -150,
  road: { half: 5, color: "#8d8a84" },
  shophouses: { x: -7.5, unit: 8, lit: 0.18, walls: ["#e8dcc0", "#cfd8d6", "#e6d29a", "#c9c2b8", "#d8c4b4", "#b8c8d8"] },
  poles: { x: -6.3, step: 18, z0: 14, lampEvery: 1, lampLights: 3, lampColor: "#ffa848", lampIntensity: 60 },
  house: { z: 0, mode: "back", backDoor: 0, kitchenLit: false, porchLit: true, wall: "#efe6d6", fence: "#d9d2c6" },
  skyline: true,
};

const SIGNS = ["ร้านข้าวต้ม", "ซ่อมมอเตอร์ไซค์", "ร้านตัดผม", "ขายของชำ", "ให้เช่า", "ร้านยา", "ก๋วยเตี๋ยวเรือ", "ซักรีด"];

const std = (color: string, o: THREE.MeshStandardMaterialParameters = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.9, ...o });
const boxAt = (parent: THREE.Object3D, size: [number, number, number], pos: [number, number, number], mat: THREE.Material | THREE.Material[], shadow = true) => {
  const m = new THREE.Mesh(new THREE.BoxGeometry(...size), mat);
  m.position.set(...pos);
  m.castShadow = shadow; m.receiveShadow = true;
  parent.add(m);
  return m;
};

/** concrete road slabs: joints every 4 studs, hairline cracks, oil stains and patched squares */
const roadCanvas = (color: string, seed: number) => {
  const S = 1024, { canvas, ctx } = makeCanvas(S), r = rng(seed);
  ctx.fillStyle = color; ctx.fillRect(0, 0, S, S);
  for (let i = 0; i < 2600; i++) { ctx.fillStyle = `rgba(${r() < 0.5 ? "0,0,0" : "255,255,255"},${0.03 + r() * 0.05})`; ctx.fillRect(r() * S, r() * S, 2 + r() * 6, 2 + r() * 6); }
  for (let i = 0; i < 6; i++) {                                                    // oil stains
    const x = r() * S, y = r() * S, rad = 30 + r() * 70, g = ctx.createRadialGradient(x, y, 0, x, y, rad);
    g.addColorStop(0, "rgba(30,26,22,0.35)"); g.addColorStop(1, "rgba(30,26,22,0)"); ctx.fillStyle = g; ctx.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }
  ctx.fillStyle = "rgba(255,255,255,0.08)"; ctx.fillRect(r() * S * 0.6, r() * S * 0.6, 200, 160);  // a newer patch
  ctx.strokeStyle = "rgba(20,18,16,0.55)"; ctx.lineWidth = 6;                       // slab joints (one slab = 4 studs = 512 px)
  for (const v of [0, 512]) { ctx.beginPath(); ctx.moveTo(0, v); ctx.lineTo(S, v); ctx.stroke(); ctx.beginPath(); ctx.moveTo(v, 0); ctx.lineTo(v, S); ctx.stroke(); }
  ctx.lineWidth = 2; ctx.strokeStyle = "rgba(20,18,16,0.45)";                      // cracks
  for (let i = 0; i < 9; i++) {
    let x = r() * S, y = r() * S; ctx.beginPath(); ctx.moveTo(x, y);
    for (let k = 0; k < 7; k++) { x += (r() - 0.5) * 90; y += (r() - 0.3) * 70; ctx.lineTo(x, y); }
    ctx.stroke();
  }
  return canvas;
};

/** a wall colour with grime running down from the top and dirt splashed up from the ground */
const wallCanvas = (color: string, seed: number) => {
  const W = 256, H = 512, { canvas, ctx } = makeCanvas(W, H), r = rng(seed);
  ctx.fillStyle = color; ctx.fillRect(0, 0, W, H);
  for (let i = 0; i < 14; i++) {
    const x = r() * W, w = 6 + r() * 26, h = 40 + r() * 200, g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, "rgba(40,36,30,0.28)"); g.addColorStop(1, "rgba(40,36,30,0)"); ctx.fillStyle = g; ctx.fillRect(x, 0, w, h);
  }
  const g = ctx.createLinearGradient(0, H - 90, 0, H); g.addColorStop(0, "rgba(50,40,30,0)"); g.addColorStop(1, "rgba(50,40,30,0.4)");
  ctx.fillStyle = g; ctx.fillRect(0, H - 90, W, 90);
  return canvas;
};

const shutterCanvas = (() => {
  let c: HTMLCanvasElement | null = null;
  return () => {
    if (c) return c;
    const { canvas, ctx } = makeCanvas(256, 256);
    ctx.fillStyle = "#a4a8ac"; ctx.fillRect(0, 0, 256, 256);
    for (let y = 0; y < 256; y += 8) { ctx.fillStyle = "rgba(0,0,0,0.25)"; ctx.fillRect(0, y, 256, 2); ctx.fillStyle = "rgba(255,255,255,0.18)"; ctx.fillRect(0, y + 2, 256, 2); }
    ctx.fillStyle = "rgba(60,50,40,0.25)"; ctx.fillRect(0, 200, 256, 56);
    return (c = canvas);
  };
})();

/** window with a steel grille pattern (เหล็กดัด) over dark glass, lit or not */
const grilleCanvas = (lit: boolean, variant: number) => {
  const S = 256, { canvas, ctx } = makeCanvas(S);
  ctx.fillStyle = lit ? "#e8b870" : "#1c2230"; ctx.fillRect(0, 0, S, S);
  if (lit) { ctx.fillStyle = "rgba(120,70,30,0.35)"; ctx.fillRect(0, S * 0.55, S, S * 0.45); }   // a curtain line
  ctx.strokeStyle = variant % 2 ? "#e8e6e0" : "#2a2a2a"; ctx.lineWidth = 7;
  ctx.strokeRect(4, 4, S - 8, S - 8);
  for (let i = 1; i < 4; i++) { ctx.beginPath(); ctx.moveTo((i * S) / 4, 0); ctx.lineTo((i * S) / 4, S); ctx.stroke(); }
  ctx.lineWidth = 4;
  if (variant % 3 === 0) for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.arc((i + 0.5) * S / 4, S / 2, S / 9, 0, Math.PI * 2); ctx.stroke(); }  // round motifs
  else for (let i = -4; i < 8; i++) { ctx.beginPath(); ctx.moveTo(i * 40, 0); ctx.lineTo(i * 40 + S, S); ctx.stroke(); }                                 // diagonals
  return canvas;
};

const signCanvas = (text: string, bg: string) => {
  const { canvas, ctx } = makeCanvas(512, 128);
  ctx.fillStyle = bg; ctx.fillRect(0, 0, 512, 128);
  ctx.strokeStyle = "rgba(255,255,255,0.7)"; ctx.lineWidth = 6; ctx.strokeRect(8, 8, 496, 112);
  ctx.fillStyle = "#ffffff"; ctx.font = "600 64px Kanit, sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.fillText(text, 256, 70);
  return canvas;
};

/** a sagging cable between two points */
const cable = (a: THREE.Vector3, b: THREE.Vector3, sag: number, radius: number, mat: THREE.Material) => {
  const mid = a.clone().lerp(b, 0.5); mid.y -= sag;
  const curve = new THREE.QuadraticBezierCurve3(a, mid, b);
  const m = new THREE.Mesh(new THREE.TubeGeometry(curve, 14, radius, 4, false), mat);
  m.castShadow = false;
  return m;
};

/** blocky tree: trunk and two or three leaf boxes */
const tree = (parent: THREE.Object3D, x: number, z: number, s: number, r: () => number) => {
  boxAt(parent, [0.8 * s, 4 * s, 0.8 * s], [x, 2 * s, z], std("#5a4030"));
  const leaf = std(["#2f5a2a", "#3a6a30", "#2a4a28"][Math.floor(r() * 3)], { roughness: 0.8 });
  boxAt(parent, [4.5 * s, 3 * s, 4.5 * s], [x, 5 * s, z], leaf);
  boxAt(parent, [3 * s, 2.2 * s, 3 * s], [x + (r() - 0.5) * s, 7 * s, z + (r() - 0.5) * s], leaf);
};

const fenceRun = (parent: THREE.Object3D, x: number, za: number, zb: number, color: string, h = 2.4) => {
  const len = Math.abs(za - zb), zc = (za + zb) / 2;
  boxAt(parent, [0.4, h, len], [x, h / 2, zc], std(color));
  boxAt(parent, [0.6, 0.18, len], [x, h + 0.09, zc], std("#8a5040"));                       // tiles along the top
  for (let z = Math.min(za, zb); z <= Math.max(za, zb); z += 3) boxAt(parent, [0.7, h + 0.3, 0.7], [x, (h + 0.3) / 2, z], std(color));
};

export const buildThaiSoi = (scene: THREE.Scene, p: ThaiSoiParams, seed: number): Vfx[] => {
  const r = rng(p.seed + seed * 0), root = new THREE.Group();
  scene.add(root);
  const len = p.z0 - p.z1, zc = (p.z0 + p.z1) / 2;

  // ground: road, gutters, aprons
  const road = new THREE.Mesh(new THREE.PlaneGeometry(p.road.half * 2, len), std("#ffffff", { map: toTexture(roadCanvas(p.road.color, p.seed), [p.road.half * 2 / 8, len / 8]) }));
  road.rotation.x = -Math.PI / 2; road.position.set(0, 0, zc); road.receiveShadow = true; root.add(road);
  for (const sx of [-1, 1]) {
    boxAt(root, [0.8, 0.06, len], [sx * (p.road.half + 0.4), 0.03, zc], std("#3a3632"), false);
    for (let z = p.z1; z < p.z0; z += 6) boxAt(root, [0.7, 0.08, 1.2], [sx * (p.road.half + 0.4), 0.05, z], std("#2a2724", { metalness: 0.4, roughness: 0.6 }), false);
    const apron = new THREE.Mesh(new THREE.PlaneGeometry(6, len), std("#9a958c"));
    apron.rotation.x = -Math.PI / 2; apron.position.set(sx * (p.road.half + 3.8), 0.02, zc); apron.receiveShadow = true; root.add(apron);
  }

  // left: shophouses
  const sh = p.shophouses, signMat = new Map<string, THREE.MeshStandardMaterial>();
  let unit = 0;
  for (let z = p.z0; z > p.z1; z -= sh.unit, unit++) {
    const storeys = r() < 0.35 ? 2 : 3, H = storeys * 4.2 + 1, cz = z - sh.unit / 2, face = sh.x;
    const wallTex = toTexture(wallCanvas(sh.walls[unit % sh.walls.length], p.seed + unit), [1, 1]);
    boxAt(root, [12, H, sh.unit - 0.1], [face - 6, H / 2, cz], std("#ffffff", { map: wallTex }));
    boxAt(root, [0.5, H + 0.2, 0.4], [face + 0.1, (H + 0.2) / 2, z - 0.1], std("#b8b0a4"));                   // party wall pier
    boxAt(root, [0.3, 0.6, sh.unit], [face + 0.1, H + 0.3, cz], std("#d8d0c4"));                              // parapet
    // ground floor: a shutter, down, half up, or open on a lit shop
    const lit = r() < sh.lit, shutter = new THREE.Mesh(new THREE.PlaneGeometry(sh.unit - 1.2, lit ? 1.4 : 3.4), std("#ffffff", { map: toTexture(shutterCanvas(), [1, lit ? 0.4 : 1]), metalness: 0.3, roughness: 0.6 }));
    shutter.rotation.y = Math.PI / 2; shutter.position.set(face + 0.06, lit ? 3.3 : 1.7, cz); root.add(shutter);
    if (lit) {
      const inside = new THREE.Mesh(new THREE.PlaneGeometry(sh.unit - 1.2, 2.6), new THREE.MeshStandardMaterial({ color: "#3a2a1a", emissive: new THREE.Color("#ffc888"), emissiveIntensity: 0.7 }));
      inside.rotation.y = Math.PI / 2; inside.position.set(face + 0.03, 1.3, cz); root.add(inside);
    }
    // awning over the ground floor
    const aw = boxAt(root, [1.8, 0.12, sh.unit - 0.4], [face + 0.9, 3.9, cz], std(["#2f6a8a", "#8a3a2a", "#3a7a4a", "#c8c0b0"][unit % 4]));
    aw.rotation.z = -0.18;
    // upper floors: windows with grilles, an air-con box, sometimes a sign
    for (let s = 1; s < storeys; s++) {
      const y = s * 4.2 + 2;
      for (const dz of [-1.9, 1.9]) {
        const w = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 2.2), new THREE.MeshStandardMaterial({ map: toTexture(grilleCanvas(r() < sh.lit, unit + s), [1, 1]), emissive: new THREE.Color("#ffffff"), emissiveIntensity: 0, roughness: 0.5 }));
        if ((w.material as THREE.MeshStandardMaterial).map && r() < sh.lit) { (w.material as THREE.MeshStandardMaterial).emissiveMap = (w.material as THREE.MeshStandardMaterial).map; (w.material as THREE.MeshStandardMaterial).emissiveIntensity = 0.55; }
        w.rotation.y = Math.PI / 2; w.position.set(face + 0.05, y, cz + dz); root.add(w);
      }
      if (r() < 0.7) boxAt(root, [0.8, 0.9, 1.3], [face + 0.45, y - 1.5, cz + (r() < 0.5 ? -3 : 3)], std("#e4e2dc"));
    }
    if (r() < 0.5) {
      const text = SIGNS[Math.floor(r() * SIGNS.length)], key = text;
      if (!signMat.has(key)) signMat.set(key, std("#ffffff", { map: toTexture(signCanvas(text, ["#b8282a", "#2a4a9a", "#1f6a4a", "#d89a20"][signMat.size % 4]), [1, 1]) }));
      const sign = new THREE.Mesh(new THREE.PlaneGeometry(sh.unit - 2, 1.4), signMat.get(key)!);
      sign.rotation.y = Math.PI / 2; sign.position.set(face + 1.0, 4.9, cz); root.add(sign);
    }
  }

  // power poles with cable bundles and street lamps
  const fx: Vfx[] = [];
  const po = p.poles, poleMat = std("#a8a49c"), wire = new THREE.MeshStandardMaterial({ color: "#121212", roughness: 0.7 });
  const glowTex = softDiscTexture(128, 0.1);
  const tops: THREE.Vector3[][] = [];
  let lamps = 0, k = 0;
  for (let z = po.z0; z > p.z1 + 10; z -= po.step, k++) {
    boxAt(root, [0.55, 13, 0.55], [po.x, 6.5, z], poleMat);
    boxAt(root, [0.3, 0.3, 3.6], [po.x, 11.8, z], poleMat);
    if (k % 3 === 1) boxAt(root, [1.1, 1.6, 1.1], [po.x - 0.8, 9.4, z], std("#7a7e80", { metalness: 0.3 }));   // transformer
    tops.push([-1.5, -0.6, 0.4, 1.4].map((dz) => new THREE.Vector3(po.x, 11.9, z + dz)).concat([new THREE.Vector3(po.x + 0.3, 9.2, z), new THREE.Vector3(po.x + 0.3, 8.6, z), new THREE.Vector3(po.x + 0.3, 8.0, z)]));
    if (k % po.lampEvery === 0) {
      const arm = boxAt(root, [3.4, 0.16, 0.16], [po.x + 1.6, 8.0, z], std("#6a6a6a")); arm.rotation.z = 0.12;
      const head = boxAt(root, [1.0, 0.3, 0.5], [po.x + 3.3, 8.2, z], std("#5a5a5a"));
      const bulb = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.08, 0.36), new THREE.MeshStandardMaterial({ color: "#000000", emissive: new THREE.Color(po.lampColor), emissiveIntensity: po.on === false ? 0 : 4 }));
      bulb.position.set(po.x + 3.3, 8.02, z); root.add(bulb);
      const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: new THREE.Color(po.lampColor).multiplyScalar(1.4), transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending }));
      glow.scale.setScalar(4); glow.position.set(po.x + 3.3, 7.9, z); if (po.on !== false) root.add(glow);
      void head;
      if (po.on !== false && lamps < po.lampLights) {
        const light = new THREE.PointLight(po.lampColor, po.lampIntensity, 30, 1.6);
        light.position.set(po.x + 3.3, 7.6, z); root.add(light); lamps++;
      }
    }
  }
  for (let i = 1; i < tops.length; i++) tops[i].forEach((b, j) => {
    const a = tops[i - 1][j];
    root.add(cable(a, b, 1.2 + ((i * 7 + j * 3) % 5) * 0.35, j >= 4 ? 0.09 : 0.035, wire));
    if (j >= 4 && (i + j) % 3 === 0) root.add(cable(a.clone().lerp(b, 0.3), a.clone().lerp(b, 0.45), 1.6, 0.06, wire)); // a hanging loop
  });

  // right: neighbours' fences, trees and houses behind
  const house = p.house;
  const hz0 = house ? house.z + 9 : 1e9, hz1 = house ? house.z - 9 : 1e9;
  for (let z = p.z0; z > p.z1; z -= 14) {
    const a = z, b = z - 14;
    if (house && b < hz0 && a > hz1) { // split the run around the family's plot
      if (a > hz0) fenceRun(root, 7.2, a, hz0, ["#d4ccc0", "#c8d0c8", "#e0d8c4"][Math.floor(r() * 3)]);
      if (b < hz1) fenceRun(root, 7.2, hz1, b, ["#d4ccc0", "#c8d0c8", "#e0d8c4"][Math.floor(r() * 3)]);
      continue;
    }
    fenceRun(root, 7.2, a, b, ["#d4ccc0", "#c8d0c8", "#e0d8c4"][Math.floor(r() * 3)]);
    if (r() < 0.75) tree(root, 10 + r() * 3, z - 4 - r() * 6, 0.9 + r() * 0.4, r);
    const hh = 6 + r() * 3;
    boxAt(root, [9, hh, 11], [17, hh / 2, z - 7], std(["#e8e0d0", "#d0d8e0", "#e8d8c0"][Math.floor(r() * 3)]));
    const roof = boxAt(root, [10, 0.5, 12], [17, hh + 0.6, z - 7], std("#8a4a3a")); roof.rotation.z = 0.08;
    if (r() < sh.lit + 0.1) {
      const w = new THREE.Mesh(new THREE.PlaneGeometry(2, 1.6), new THREE.MeshStandardMaterial({ color: "#000", emissive: new THREE.Color("#ffd8a0"), emissiveIntensity: 0.8 }));
      w.rotation.y = -Math.PI / 2; w.position.set(12.45, hh - 2, z - 5); root.add(w);
    }
  }

  // the family's house
  if (house) {
    const hz = house.z, wall = std(house.wall), fence = house.fence;
    // a two-storey house with a hip roof behind the fence, its side facing the street
    boxAt(root, [10, 9, 14], [16, 4.5, hz], wall);
    const roof = new THREE.Mesh(new THREE.ConeGeometry(11.5, 3.5, 4, 1), std("#7a3e30"));
    roof.rotation.y = Math.PI / 4; roof.scale.set(1, 1, 1.35); roof.position.set(16, 10.75, hz); roof.castShadow = true; root.add(roof);
    // stainless water tank on a stand, the most Thai thing on a back wall
    boxAt(root, [1.6, 2, 1.6], [12, 1, hz - 5.5], std("#8a8a88"));
    const tank = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.1, 2.6, 20), std("#d8dce0", { metalness: 0.8, roughness: 0.3 }));
    tank.position.set(12, 3.3, hz - 5.5); tank.castShadow = true; root.add(tank);
    if (house.mode === "back") {
      fenceRun(root, 7.2, hz + 9, hz + 1.4, fence);
      fenceRun(root, 7.2, hz - 1.4, hz - 9, fence);
      // the back door in the fence: a steel door on a hinge at its +z edge, opening inward (away from the street)
      boxAt(root, [0.5, 2.9, 0.4], [7.2, 1.45, hz + 1.35], std(fence)); boxAt(root, [0.5, 2.9, 0.4], [7.2, 1.45, hz - 1.35], std(fence));
      const hinge = new THREE.Group(); hinge.position.set(7.2, 0, hz + 1.15); root.add(hinge);
      const door = boxAt(hinge, [0.12, 2.6, 2.3], [0, 1.3, -1.15], std("#4a6a5a", { metalness: 0.3, roughness: 0.6 }));
      void door;
      hinge.rotation.y = -THREE.MathUtils.degToRad(80 * house.backDoor);
      if (house.backDoorTo !== undefined) {
        const a = house.backDoor, b = house.backDoorTo, f0 = house.backDoorF0 ?? 0, f1 = house.backDoorF1 ?? 30;
        fx.push({ object: new THREE.Group(), update: (f) => { const u = Math.min(1, Math.max(0, (f - f0) / Math.max(1, f1 - f0))); hinge.rotation.y = -THREE.MathUtils.degToRad(80 * (a + (b - a) * u * u * (3 - 2 * u))); } });
      }
      if (Math.max(house.backDoor, house.backDoorTo ?? 0) > 0) {                                                    // light from the open door
        const spill = new THREE.PointLight("#ffd8a8", 12, 10, 1.6); spill.position.set(9, 2, hz); root.add(spill);
      }
      // kitchen window on the house wall, seen over the fence
      const kw = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 1.8), new THREE.MeshStandardMaterial({
        map: toTexture(grilleCanvas(house.kitchenLit, 1), [1, 1]), emissive: new THREE.Color(house.kitchenLit ? "#ffffff" : "#000000"),
        emissiveMap: house.kitchenLit ? toTexture(grilleCanvas(true, 1), [1, 1]) : null, emissiveIntensity: house.kitchenLit ? 0.9 : 0,
      }));
      kw.rotation.y = -Math.PI / 2; kw.position.set(10.95, 4.2, hz + 3); root.add(kw);
      if (house.kitchenLit) { const kl = new THREE.PointLight("#ffd0a0", 10, 9, 1.6); kl.position.set(9.5, 4.2, hz + 3); root.add(kl); }
    } else {
      // front: an open sliding gate, a porch with a lamp, the front door and its bell, a spirit house
      fenceRun(root, 7.2, hz + 9, hz + 3, fence);
      fenceRun(root, 7.2, hz - 4, hz - 9, fence);
      boxAt(root, [0.3, 2.2, 6.5], [7.6, 1.1, hz - 6.5], std("#3a3a3a", { metalness: 0.5, roughness: 0.5 }));   // gate slid open behind the fence
      const yard = new THREE.Mesh(new THREE.PlaneGeometry(4, 18), std("#b8b0a4")); yard.rotation.x = -Math.PI / 2; yard.position.set(9.2, 0.03, hz); yard.receiveShadow = true; root.add(yard);
      boxAt(root, [0.3, 0.4, 0.3], [7.45, 1.6, hz + 3.3], std("#f4f2ee"));                                          // doorbell box on the gate pier
      boxAt(root, [0.1, 0.12, 0.12], [7.31, 1.6, hz + 3.3], new THREE.MeshStandardMaterial({ color: "#000", emissive: new THREE.Color("#ff3a2a"), emissiveIntensity: 2 }));
      boxAt(root, [0.3, 4.6, 2.6], [11.05, 2.3, hz], std("#6a4a32"));                                                // front door
      boxAt(root, [0.35, 0.25, 0.25], [10.9, 1.8, hz - 0.8], std("#d8b860", { metalness: 0.7, roughness: 0.3 }));   // handle
      boxAt(root, [3.4, 0.3, 7], [9.4, 6.3, hz], std("#7a3e30"));                                                      // porch roof
      boxAt(root, [1.2, 0.5, 2.6], [10.2, 0.25, hz], std("#a8a098"));                                                // step
      boxAt(root, [0.8, 1.2, 1.6], [10.4, 0.6, hz + 2.4], std("#8a6a4a"));                                           // shoe rack
      if (house.porchLit) {
        boxAt(root, [0.4, 0.4, 0.4], [10.85, 5.2, hz + 1.9], new THREE.MeshStandardMaterial({ color: "#000", emissive: new THREE.Color("#ffd7a0"), emissiveIntensity: 0.55 }));
        const pl = new THREE.PointLight("#ffcf98", 9, 14, 1.6); pl.position.set(9.8, 5.0, hz + 1.6); root.add(pl);
      }
      const sp = new THREE.Group(); sp.position.set(9.0, 0, hz - 7); root.add(sp);                                  // spirit house
      boxAt(sp, [0.4, 2.6, 0.4], [0, 1.3, 0], std("#e8e2d6"));
      boxAt(sp, [1.6, 1.1, 1.6], [0, 3.2, 0], std("#c8a040", { metalness: 0.4, roughness: 0.5 }));
      const spr = new THREE.Mesh(new THREE.ConeGeometry(1.25, 1.2, 4), std("#b8302a")); spr.rotation.y = Math.PI / 4; spr.position.set(0, 4.35, 0); sp.add(spr);
      for (const dx of [-0.5, 0.5]) boxAt(sp, [0.12, 0.5, 0.12], [dx, 2.85, 0.75], std("#d82a2a"));
      for (let i = 0; i < 4; i++) boxAt(root, [0.8, 0.8, 0.8], [8.4, 0.4, hz + 4.5 + i * 1.1], std("#8a5a3a"));  // potted plants
      for (let i = 0; i < 4; i++) boxAt(root, [0.9, 0.8, 0.9], [8.4, 1.2, hz + 4.5 + i * 1.1], std("#3a7a3a"));
    }
  }

  // skyline at the end of the soi: condo towers with a few lit windows
  if (p.skyline) {
    const { canvas, ctx } = makeCanvas(128, 256);
    ctx.fillStyle = "#141a28"; ctx.fillRect(0, 0, 128, 256);
    const wr = rng(p.seed + 99);
    for (let y = 8; y < 256; y += 12) for (let x = 6; x < 128; x += 14) if (wr() < 0.22) { ctx.fillStyle = wr() < 0.5 ? "#ffd89a" : "#cfe0ff"; ctx.fillRect(x, y, 7, 6); }
    const tex = toTexture(canvas, [1, 1]);
    const tm = new THREE.MeshStandardMaterial({ color: "#ffffff", map: tex, emissive: new THREE.Color("#ffffff"), emissiveMap: tex, emissiveIntensity: 0.5, fog: false });
    for (let i = 0; i < 6; i++) {
      const h = 40 + wr() * 50, w = 14 + wr() * 12;
      const t = new THREE.Mesh(new THREE.BoxGeometry(w, h, w), tm); t.position.set(-40 + i * 17 + wr() * 6, h / 2, p.z1 - 60 - wr() * 40); root.add(t);
    }
  }
  return fx;
};
