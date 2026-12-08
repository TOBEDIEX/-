// 3D bridge shots for "The Pumpkin King and the Crate" (three.js). Each shot is deterministic: renderShot(t).
// The characters are the same rig as the 2D film, drawn into textures on flat cards that turn to face the camera.
// Shots that hand over to the 2D film end on the exact film frame (#film overlay), so the cut is invisible.
import * as THREE from './vendor/three.module.js';

const W = 1920, H = 1080;
const BG = '#15102a'; // Manim insert background
const canvas = document.getElementById('gl');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(1);
renderer.setSize(W, H, false);
renderer.outputColorSpace = THREE.SRGBColorSpace;
const camera = new THREE.PerspectiveCamera(30, W / H, 0.1, 2000);
const filmImg = document.getElementById('film');
const ov = document.getElementById('ov');
const DATA = await (await fetch('../manim/data.json')).json();

// ---------- small math ----------
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const lerp = (a, b, x) => a + (b - a) * x;
const prog = (t, a, b) => clamp((t - a) / (b - a));
const ease = (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
const easeOut = (x) => 1 - Math.pow(1 - x, 3);
const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
const lerpV = (a, b, x) => a.clone().lerp(b, x);
const interp = (rows, t, col) => { // rows sorted by rows[i][0]
  if (t <= rows[0][0]) return rows[0][col];
  for (let i = 1; i < rows.length; i++) if (rows[i][0] >= t) { const a = rows[i - 1], b = rows[i]; return lerp(a[col], b[col], (t - a[0]) / (b[0] - a[0])); }
  return rows[rows.length - 1][col];
};
const U = 1.35; // one Manim unit in metres on the frontal plane (camera at FRONT, 30° fov: 10.8 m tall)
const FRONT = 10.8 / 2 / Math.tan((15 * Math.PI) / 180);
const MU = (x, y) => V3(x * U, y * U, 0);

function setCam(pos, look, up = V3(0, 1, 0), fov = 30) {
  camera.position.copy(pos); camera.up.copy(up); camera.fov = fov; camera.updateProjectionMatrix(); camera.lookAt(look);
}
// the 2D film's side-view camera {x (m), y (px), z} as an almost-orthographic perspective camera looking along −z
function sideMatch(cx, cy, z, fov = 20) {
  const ppm = 100 * z, D = 540 / (Math.tan((fov / 2) * Math.PI / 180) * ppm);
  const yUp = -((540 - GROUND_Y - cy) / z) / 100;
  return { pos: V3(cx, yUp, D), look: V3(cx, yUp, 0), fov };
}
function toScreen(v) { const p = v.clone().project(camera); return [(p.x + 1) / 2 * W, (1 - p.y) / 2 * H, p.z]; }

// ---------- materials and props ----------
const mat = (c, emi = 0.35, extra = {}) => new THREE.MeshLambertMaterial({ color: c, emissive: new THREE.Color(c).multiplyScalar(emi), ...extra });
function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
const glowTex = canvasTex(128, 128, (g) => { const r = g.createRadialGradient(64, 64, 0, 64, 64, 64); r.addColorStop(0, 'rgba(255,207,112,0.75)'); r.addColorStop(1, 'rgba(255,207,112,0)'); g.fillStyle = r; g.fillRect(0, 0, 128, 128); });
const skyTex = canvasTex(16, 512, (g) => { const r = g.createLinearGradient(0, 0, 0, 512); r.addColorStop(0, '#070712'); r.addColorStop(1, '#1d1433'); g.fillStyle = r; g.fillRect(0, 0, 16, 512); });
const woodTex = canvasTex(256, 256, (g) => {
  g.fillStyle = '#b9793e'; g.fillRect(0, 0, 256, 256); g.strokeStyle = '#94592a'; g.lineWidth = 8;
  for (const y of [85, 170]) { g.beginPath(); g.moveTo(0, y); g.lineTo(256, y); g.stroke(); }
  g.strokeStyle = 'rgba(122,74,30,0.55)'; g.lineWidth = 14; g.beginPath(); g.moveTo(0, 0); g.lineTo(256, 256); g.moveTo(256, 0); g.lineTo(0, 256); g.stroke();
  g.strokeStyle = '#3d220c'; g.lineWidth = 14; g.strokeRect(0, 0, 256, 256);
  g.font = '800 54px Kanit'; g.textAlign = 'center'; g.lineWidth = 10; g.strokeStyle = '#3d220c'; g.strokeText('20 kg', 128, 148); g.fillStyle = '#fff3dc'; g.fillText('20 kg', 128, 148);
});
const rockTex = canvasTex(256, 512, (g) => {
  g.fillStyle = '#a39d92'; g.fillRect(0, 0, 256, 512);
  for (let i = 0; i < 70; i++) { g.fillStyle = i % 2 ? '#8f897f' : '#b3ada2'; g.beginPath(); const x = (i * 97) % 256, y = (i * 211) % 512; g.ellipse(x, y, 30 + (i % 5) * 8, 10 + (i % 3) * 6, (i % 7) * 0.4, 0, 7); g.fill(); }
});
rockTex.wrapS = rockTex.wrapT = THREE.RepeatWrapping;

let scene;
function newScene(bg = 'sky') {
  scene = new THREE.Scene();
  scene.background = bg === 'sky' ? skyTex : new THREE.Color(BG);
  scene.add(new THREE.HemisphereLight('#8f86c9', '#2a2140', 1.6));
  const moon = new THREE.DirectionalLight('#dfe3ff', 1.1); moon.position.set(-20, 40, 25); scene.add(moon);
  if (bg === 'sky') {
    const pts = [], rnd = mulberry(7);
    for (let i = 0; i < 900; i++) { const a = rnd() * Math.PI * 2, e = 0.06 + rnd() * 1.2, r = 600; pts.push(Math.cos(a) * Math.cos(e) * r, Math.sin(e) * r, Math.sin(a) * Math.cos(e) * r); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    scene.add(new THREE.Points(g, new THREE.PointsMaterial({ color: '#ffffff', size: 2.2, sizeAttenuation: false, transparent: true, opacity: 0.7, fog: false })));
    const moonTex = canvasTex(256, 256, (g2) => { g2.fillStyle = '#e8e0c8'; g2.beginPath(); g2.arc(128, 128, 100, 0, 7); g2.fill(); g2.fillStyle = '#b8af99'; g2.beginPath(); g2.arc(160, 110, 80, 0, 7); g2.fill(); });
    const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: moonTex, fog: false })); m.position.set(120, 160, -380); m.scale.set(40, 40, 1); scene.add(m);
  }
  return scene;
}
function mulberry(a) { return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

function lantern(x, z) {
  const g = new THREE.Group();
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 2, 8), mat('#2b2238', 0.2)); pole.position.y = 1; g.add(pole);
  const pk = new THREE.Mesh(new THREE.SphereGeometry(0.22, 16, 12), mat('#F7892A', 0.9)); pk.scale.y = 0.8; pk.position.y = 2.05; g.add(pk);
  const gl = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); gl.scale.set(1.9, 1.9, 1); gl.position.y = 2.0; g.add(gl);
  const pl = new THREE.PointLight('#ffcf70', 6, 7, 1.6); pl.position.y = 2.0; g.add(pl);
  g.position.set(x, 0, z); scene.add(g); return g;
}
function backdrop(z = -90) { // dark hills and the castle silhouette, as in the film
  const tex = canvasTex(2048, 512, (g) => {
    g.fillStyle = '#241a3a'; g.beginPath(); g.moveTo(0, 512); g.quadraticCurveTo(350, 200, 800, 330); g.quadraticCurveTo(1300, 420, 2048, 300); g.lineTo(2048, 512); g.fill();
    g.fillStyle = '#2e2348'; const x = 1250, y = 150; g.fillRect(x, y + 60, 180, 302); g.fillRect(x - 40, y, 70, 362); g.fillRect(x + 150, y, 70, 362);
    g.beginPath(); g.moveTo(x - 40, y); g.lineTo(x - 5, y - 60); g.lineTo(x + 30, y); g.moveTo(x + 150, y); g.lineTo(x + 185, y - 60); g.lineTo(x + 220, y); g.fill();
    g.fillStyle = 'rgba(255,207,112,0.5)'; g.fillRect(x + 70, y + 120, 40, 60);
  });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(520, 65), new THREE.MeshBasicMaterial({ map: tex, transparent: true, fog: false }));
  m.position.set(0, 2, z * 2.6); scene.add(m); return m;
}
function crate3d() {
  const g = new THREE.Group();
  const box = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshLambertMaterial({ map: woodTex, emissive: '#3a2410' })); box.position.y = 0.5; g.add(box);
  for (const [x, z, r] of [[-0.26, -0.1, 0.2], [0.04, 0.12, 0.24], [0.3, -0.15, 0.19]]) {
    const p = new THREE.Mesh(new THREE.SphereGeometry(r, 18, 12), mat('#F7892A', 0.45)); p.scale.y = 0.8; p.position.set(x, 1 + r * 0.7, z); g.add(p);
    const st = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.1, 6), mat('#6B8E23', 0.4)); st.position.set(x, 1 + r * 1.45, z); g.add(st);
  }
  scene.add(g); return g;
}
function blob(r = 0.6) { // contact shadow
  const t = canvasTex(64, 64, (g) => { const q = g.createRadialGradient(32, 32, 0, 32, 32, 32); q.addColorStop(0, 'rgba(0,0,0,0.45)'); q.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = q; g.fillRect(0, 0, 64, 64); });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(r * 2, r * 0.9), new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false }));
  m.rotation.x = -Math.PI / 2; m.position.y = 0.01; scene.add(m); return m;
}

// a 2D character drawn by the film's own code onto a card in the 3D world
function card2d(wPx, hPx, footY, drawSvg) {
  const c = document.createElement('canvas'); c.width = wPx * 2; c.height = hPx * 2;
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(wPx / 100, hPx / 100), new THREE.MeshBasicMaterial({ map: tex, transparent: true, alphaTest: 0.04, side: THREE.DoubleSide }));
  const g = new THREE.Group(); m.position.y = (hPx / 2 - footY) / 100; g.add(m); scene.add(g);
  return {
    g, m,
    async draw(arg) {
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${c.width}" height="${c.height}" viewBox="0 0 ${wPx} ${hPx}">${BASE_DEFS}${drawSvg(wPx / 2, hPx - footY, arg)}</svg>`;
      const img = new Image(); img.src = 'data:image/svg+xml;base64,' + btoa(unescape(encodeURIComponent(svg))); await img.decode();
      const ctx = c.getContext('2d'); ctx.clearRect(0, 0, c.width, c.height); ctx.drawImage(img, 0, 0); tex.needsUpdate = true;
    },
    face() { g.rotation.y = Math.atan2(camera.position.x - g.position.x, camera.position.z - g.position.z); },
  };
}
const kingCard = () => card2d(320, 320, 30, (x, y, p) => kingR(x, y, p));
const minionCard = () => card2d(200, 160, 12, (x, y, st) => minion(x, y, st.sc || 0.9, st));

// film frames (rendered by render3d.mjs from the 2D film) as textures and as the hand-over overlay
const FILMS = {};
window.setFilm = async (key, url) => {
  const img = new Image(); img.src = url; await img.decode();
  const t = new THREE.Texture(img); t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; FILMS[key] = { img, tex: t, url };
};
function showFilm(key, op) { if (op > 0.002) { if (filmImg.dataset.k !== key) { filmImg.src = FILMS[key].url; filmImg.dataset.k = key; } } filmImg.style.opacity = op.toFixed(3); }

// overlay text (Kanit, same label style as the film)
let OV = '';
const label = (x, y, s, col = '#f4efe6', size = 34, op = 1, anchor = 'middle') => { if (op > 0.01) OV += lbl(x, y, s, col, size, anchor, op); };
const caption = (s, col, op) => { if (op > 0.01) OV += capBar(s, col, op); };
const fadeRect = (col, op) => { if (op > 0.002) OV += `<rect width="${W}" height="${H}" fill="${col}" opacity="${op.toFixed(3)}"/>`; };

// ---------- sound cues (read by shots_sfx.py) ----------
window.SHOT_FX = [];

// =====================================================================
// SHOTS
// =====================================================================
const SHOTS = {};

// ---- S1: a new yard. Crane up from the side to straight overhead, landing on the film's top view ----
SHOTS.crane = {
  dur: 8, film: { end: STORY.T5 + 0.5 }, cues: [[0.6, 'whoosh_slow'], [2.4, 'steps'], [5.6, 'chime']],
  setup() {
    newScene('sky'); scene.fog = new THREE.Fog('#1a1430', 30, 140);
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), mat('#2a2140', 0.5)); floor.rotation.x = -Math.PI / 2; scene.add(floor);
    const grid = new THREE.GridHelper(400, 400 / 1.45, '#3a2f57', '#3a2f57'); grid.position.y = 0.01; scene.add(grid); this.grid = grid;
    for (const [x, z] of [[-7, -6], [7, -6], [-7, 6], [7, 6], [-14, 0], [14, 0]]) lantern(x, z);
    backdrop(-110);
    this.crate = crate3d(); // crate centre at the origin, like the film's top view at the start of Act 5
    blob(0.8).position.set(0, 0.01, 0.05);
    this.king = kingCard(); this.kb = blob(0.5);
  },
  async frame(t) {
    // the king stands by the crate, looks up at the camera, then walks off to the south-west
    const walk = prog(t, 2.4, 6.5);
    const kx = lerp(-1.3, -8, walk), kz = lerp(0.6, 6, walk);
    this.king.g.position.set(kx, 0, kz); this.kb.position.set(kx, 0.01, kz);
    const p = { t, face: walk > 0 ? -1 : 1, d: walk * 8.6, speed: walk > 0 && walk < 1 ? 1.4 : 0, eyes: t < 1.6 ? 'happy' : t < 2.4 ? 'round' : 'happy' };
    if (t > 1.2 && t < 2.4) { p.eyeDY = -16; p.headTilt = -8; }
    await this.king.draw(p);
    // camera: side, ground level -> crane over -> straight down, matching the film's top-view framing
    const z = 0.8 + 0.2 * (0.5 / 4), ppm = 100 * z, h = 540 / (Math.tan((15 * Math.PI) / 180) * ppm);
    const endLook = V3(80 / 100, 0, -40 / 100);
    const q = ease(prog(t, 0.4, 7.0));
    const ang = lerp(0.08, Math.PI / 2 - 0.0005, q); // elevation
    const dist = lerp(9, h, q), yaw = lerp(-0.25, 0, q);
    const look = lerpV(V3(-0.4, 0.8, 0), endLook, q);
    const pos = V3(look.x + Math.sin(yaw) * Math.cos(ang) * dist, look.y + Math.sin(ang) * dist, look.z + Math.cos(yaw) * Math.cos(ang) * dist);
    setCam(pos, look, lerpV(V3(0, 1, 0), V3(0, 0, -1), prog(q, 0.85, 1)).normalize());
    this.king.face();
    showFilm('end', prog(t, 7.0, 7.6));
    fadeRect('#000', 1 - prog(t, 0, 0.5));
    label(W / 2, 980, 'สนามฝึก · มองจากด้านบน', '#cdbfe6', 30, Math.min(prog(t, 4.6, 5.2), 1 - prog(t, 6.6, 7.0)));
    window.FX_K = walk > 0 && walk < 1;
  },
};

// ---- S2: look over the edge of the 20 m cliff; a ghost crate shows what would have happened ----
const CL = { H: 20, x0: -0.58 };
SHOTS.drop = {
  dur: 9, cues: [[0.8, 'whoosh_slow'], [3.6, 'tip'], [3.95, 'fall'], [5.95, 'thud'], [6.3, 'chime']],
  setup() {
    newScene('sky'); scene.fog = new THREE.Fog('#1d1433', 30, 120);
    const top = new THREE.Mesh(new THREE.BoxGeometry(80, 2, 30), mat('#cfc8bb', 0.25)); top.position.set(-40, -1, 0); scene.add(top);
    const face = new THREE.Mesh(new THREE.BoxGeometry(2, CL.H - 2, 30), new THREE.MeshLambertMaterial({ map: rockTex, emissive: '#2a2622' }));
    rockTex.repeat.set(4, 3); face.position.set(-1, -(CL.H + 2) / 2 + 0, 0); scene.add(face);
    const bottom = new THREE.Mesh(new THREE.PlaneGeometry(300, 300), mat('#4a4058', 0.35)); bottom.rotation.x = -Math.PI / 2; bottom.position.set(100, -CL.H, 0); scene.add(bottom);
    for (let x = -30; x < -2; x += 7) lantern(x + 3.5, -2.2);
    backdrop(-140);
    this.crate = crate3d(); this.crate.position.set(CL.x0, 0, 0); blob(0.8).position.set(CL.x0, 0.01, 0.05);
    this.ghosts = [];
    for (let i = 0; i < 11; i++) {
      const g = crate3d(); g.traverse((o) => { if (o.material) { o.material = o.material.clone(); o.material.transparent = true; o.material.opacity = 0; o.material.depthWrite = false; } });
      this.ghosts.push(g);
    }
    this.king = kingCard();
    const rope = new THREE.BufferGeometry(); rope.setAttribute('position', new THREE.Float32BufferAttribute(new Array(6).fill(0), 3));
    this.rope = new THREE.Line(rope, new THREE.LineBasicMaterial({ color: '#c9a27a' })); scene.add(this.rope);
    this.ruler = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, CL.H, 8), new THREE.MeshBasicMaterial({ color: '#ffd43b', transparent: true, opacity: 0 })); this.ruler.position.set(0.4, -CL.H / 2, 1.2); scene.add(this.ruler);
  },
  async frame(t) {
    // the king, hauling the rope home on the left, stops and turns to look
    const kx = -4.6 - 0.5 * prog(t, 0, 1.2);
    this.king.g.position.set(kx, 0, 0.3);
    const p = { t, face: t < 1.6 ? -1 : 1, d: 0, speed: 0, eyes: t < 3.4 ? 'happy' : 'wow', handN: [-120, -700], handF: [-140, -680] };
    if (t > 3.4) { p.handN = [120, -1100]; p.handF = [60, -1050]; }
    await this.king.draw(p); this.king.face();
    this.rope.geometry.setFromPoints([V3(CL.x0 - 0.5, 0.6, 0), V3(kx + 0.2, 1.0, 0.3)]);
    // camera: side view of the crate at the edge -> out over the drop, looking down the face
    const q = ease(prog(t, 0.6, 3.6)), q2 = ease(prog(t, 4.0, 6.0));
    const pos = lerpV(lerpV(V3(-3.2, 1.6, 11), V3(3, 1.5, 16), q), V3(5, -8.5, 40), q2);
    const look = lerpV(lerpV(V3(-2.8, 0.8, 0), V3(0.5, -2, 0), q), V3(1.5, -9.5, 0), q2);
    setCam(pos, look, V3(0, 1, 0), lerp(34, 38, q2));
    // ghost crate: slides off the edge at 3.6 s, falls freely 20 m (h = ½gt²), leaving a copy every 0.2 s
    const tf = t - 3.95;
    const ghostAt = (s) => (s < 0 ? null : { x: 0.25 + 0.4 * s, y: -0.5 * 10 * s * s, rot: -Math.min(s * 1.4, 0.5) });
    this.ghosts.forEach((g, i) => {
      let st, op = 0;
      if (i === 0) { // the moving ghost
        if (t >= 3.6 && t < 3.95) { const k = prog(t, 3.6, 3.95); st = { x: lerp(CL.x0, 0.25, k), y: 0, rot: -0.3 * k }; op = 0.85; }
        else if (tf >= 0) { st = ghostAt(Math.min(tf, 2)); op = 0.85; }
      } else { const s = i * 0.2; if (tf >= s && s <= 2) { st = ghostAt(s); op = 0.4 * (1 - prog(t, 7.6, 8.4)); } }
      if (st) { g.position.set(st.x, st.y, 0); g.rotation.z = st.rot; }
      g.traverse((o) => { if (o.material) o.material.opacity = op; });
      g.visible = op > 0;
    });
    this.ruler.material.opacity = prog(t, 4.2, 4.8);
    const [rx, ry] = toScreen(V3(0.4, -CL.H / 2, 1.2));
    label(rx - 24, ry, 'สูง 20 m', '#ffd43b', 44, prog(t, 4.4, 5.0), 'end');
    caption('ถ้าลังไถลตกลงไป...', '#f4efe6', Math.min(prog(t, 2.0, 2.4), 1 - prog(t, 5.4, 5.8)));
    if (tf > 2) { const [lx, ly] = toScreen(V3(0.6 + 0.8, -CL.H + 1.4, 0)); label(lx, ly, '2 s', '#7fe3d6', 44, prog(t, 6.1, 6.5) * (1 - prog(t, 8.2, 8.6))); }
    fadeRect('#000', 1 - prog(t, 0, 0.5));
    fadeRect(BG, prog(t, 8.3, 9));
  },
};

// ---- E1: establishing the frozen pond, then down to the film's side view of Act 7 ----
SHOTS.ice = {
  dur: 7, film: { end: STORY.T7 + 1.0 }, cues: [[0.4, 'whoosh_slow'], [0, 'wind']],
  setup() {
    newScene('sky'); scene.fog = new THREE.Fog('#1d1433', 30, 120);
    const ice = new THREE.Mesh(new THREE.PlaneGeometry(400, 160), new THREE.MeshPhongMaterial({ color: '#bfe3f2', emissive: '#7fa3b4', shininess: 60, specular: '#555555' }));
    ice.rotation.x = -Math.PI / 2; ice.position.z = -40; scene.add(ice);
    const snow = (x, z, s) => { for (let k = 0; k < 4; k++) { const m = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 12), mat('#eef6fb', 0.55)); m.scale.set(s * (1.3 - k * 0.2), s * (0.55 - k * 0.08), s); m.position.set(x + k * 0.9 * s * 0.5, 0, z + (k % 2) * 0.8); scene.add(m); } };
    snow(ICE.bankL - 1.4, 0, 1.4); snow(ICE.bankR + 1.3, 0, 1.4); snow(-22, -14, 3); snow(25, -16, 3.5);
    for (let m = -14; m <= 30; m += 7) lantern(m + 0.5, -1.5);
    backdrop(-120);
    this.crate = crate3d(); this.crate.position.set(ICE.xC0, 0, 0);
    this.king = kingCard(); this.kingR = kingCard();
    this.kingR.m.scale.y = -1; this.kingR.m.position.y *= -1; this.kingR.m.material.opacity = 0.18;
  },
  async frame(t) {
    // the king shuffles in from the far left and stops at x = −4 m, where Act 7 picks him up
    const k = easeOut(prog(t, 0.3, 6.4));
    const x = lerp(-11, -4, k), sp = 7 * (1 - k) * 3 / 6.1;
    const p = { t, face: 1, d: x, speed: Math.min(sp, 0.9), eyes: 'round', cape: 0.2 };
    p.handN = [260, -820 + Math.sin(t * 5) * 90]; p.handF = [-260, -820 - Math.sin(t * 5) * 90]; p.lean = Math.sin(t * 5) * 9 * (1 - prog(t, 6, 7));
    this.king.g.position.set(x, 0, 0); this.kingR.g.position.set(x, 0, 0);
    await this.king.draw(p); await this.kingR.draw(p);
    const s = sideMatch(-0.6, 60, 1.7);
    const q = ease(prog(t, 0.2, 6.4));
    const pos = lerpV(V3(6, 11, 26), s.pos, q), look = lerpV(V3(1, 0, -2), s.look, q);
    setCam(pos, look, V3(0, 1, 0), lerp(40, s.fov, q));
    this.king.face(); this.kingR.g.rotation.y = this.king.g.rotation.y;
    label(W / 2, 980, 'บ่อน้ำแข็ง', '#cdbfe6', 30, Math.min(prog(t, 1.0, 1.6), 1 - prog(t, 3.6, 4.2)));
    showFilm('end', prog(t, 6.4, 7.0));
    fadeRect('#000', 1 - prog(t, 0, 0.6));
    window.FX_K = true;
  },
};

// ---- E2: establishing the seesaw, then round to the film's side view of Act 8 ----
SHOTS.seesaw = {
  dur: 7, film: { end: STORY.T8 + 1.0 }, cues: [[0.4, 'whoosh_slow']],
  setup() {
    newScene('sky'); scene.fog = new THREE.Fog('#1d1433', 30, 120);
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(400, 90), mat('#cfc8bb', 0.35)); ground.rotation.x = -Math.PI / 2; ground.position.z = -25; scene.add(ground);
    for (let m = -14; m <= 30; m += 7) lantern(m + 0.5, -1.5);
    backdrop(-120);
    const tri = new THREE.Shape([new THREE.Vector2(-0.4, 0), new THREE.Vector2(0, SAW.h), new THREE.Vector2(0.4, 0)]);
    const piv = new THREE.Mesh(new THREE.ExtrudeGeometry(tri, { depth: 0.6, bevelEnabled: false }), mat('#6c5a8e', 0.35)); piv.position.z = -0.3; scene.add(piv);
    const plank = new THREE.Group(); plank.position.set(0, SAW.h, 0); scene.add(plank);
    const b = new THREE.Mesh(new THREE.BoxGeometry(6, 0.14, 0.5), mat('#c58b4e', 0.35)); b.position.y = 0.05; plank.add(b);
    for (const sd of [-1, 1]) { const h = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.3, 8), mat('#8a5a2e', 0.3)); h.position.set(sd * 2.72, 0.27, 0); plank.add(h); }
    plank.rotation.z = -(SAW.max * Math.PI) / 180; this.plank = plank;
    this.min = minionCard();
    const r = -(SAW.max * Math.PI) / 180; this.min.g.position.set(3 * Math.cos(r), SAW.h + 3 * Math.sin(r) + 0.1, 0);
    this.king = kingCard();
  },
  async frame(t) {
    const k = prog(t, 0.6, 6.2);
    const x = lerp(-12, -7, easeOut(k));
    this.king.g.position.set(x, 0, 0);
    await this.king.draw({ t, face: 1, d: x, speed: k < 1 ? 1.3 * (1 - k) + 0.2 : 0, eyes: 'happy' });
    await this.min.draw({ sc: 0.6, flip: true, lean: -SAW.max * 0.8, eyes: 'o' });
    const s = sideMatch(-2.5, 20, 1.65);
    const q = ease(prog(t, 0.2, 6.4));
    const yaw = lerp(0.9, 0, q), d = lerp(11, s.pos.z, q);
    const look = lerpV(V3(0, 0.8, 0), s.look, q);
    const pos = V3(look.x + Math.sin(yaw) * d, lerp(4.5, s.pos.y, q), look.z + Math.cos(yaw) * d);
    setCam(pos, look, V3(0, 1, 0), lerp(38, s.fov, q));
    this.king.face(); this.min.face();
    label(W / 2, 980, 'สวนกระดานหก', '#cdbfe6', 30, Math.min(prog(t, 1.0, 1.6), 1 - prog(t, 3.6, 4.2)));
    showFilm('end', prog(t, 6.4, 7.0));
    fadeRect('#000', 1 - prog(t, 0, 0.6));
    window.FX_K = k < 1;
  },
};

// ---- L-shots: the scene lies back like a floor and the thing the insert is about rises out of it ----
function liftShot(film, dur, hero) {
  return {
    dur, film: { start: film }, cues: [[0.2, 'whoosh_slow'], [1.6, 'rise'], [3.0, 'whoosh']],
    setup() {
      newScene('bg');
      this.plane = new THREE.Mesh(new THREE.PlaneGeometry(19.2, 10.8), new THREE.MeshBasicMaterial({ map: FILMS.start.tex, transparent: true }));
      scene.add(this.plane);
      hero.setup.call(this);
    },
    async frame(t) {
      const a = ease(prog(t, 0, 1.6)), b = ease(prog(t, 2.4, 3.9));
      // the film frame tilts back into a floor and fades as the hero takes over
      this.plane.rotation.x = -a * 1.25; this.plane.position.set(0, -a * 2.2, -a * 3);
      this.plane.material.opacity = 1 - prog(t, 2.3, 3.6);
      const up = V3(0, 1, 0);
      const pos = lerpV(lerpV(V3(0, 0, FRONT), V3(0, 9, 13), a), V3(0, 0, FRONT), b);
      const look = lerpV(lerpV(V3(0, 0, 0), V3(0, -1.5, -2), a), V3(0, 0, 0), b);
      setCam(pos, look, up, 30);
      await hero.frame.call(this, t, a, b);
      fadeRect(BG, prog(t, dur - 0.35, dur));
    },
  };
}
function tube(points, color, r = 0.05) {
  const curve = new THREE.CatmullRomCurve3(points);
  return new THREE.Mesh(new THREE.TubeGeometry(curve, Math.max(points.length * 2, 8), r, 8, false), new THREE.MeshBasicMaterial({ color, transparent: true }));
}
function arrow3d(color, r = 0.07) {
  const g = new THREE.Group(), m = new THREE.MeshBasicMaterial({ color, transparent: true });
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 1, 12), m); const head = new THREE.Mesh(new THREE.ConeGeometry(r * 3, r * 7, 16), m);
  g.add(shaft, head); scene.add(g);
  g.set = (from, to, op = 1) => { const d = to.clone().sub(from), L = d.length(), hl = Math.min(r * 7, L * 0.45);
    shaft.scale.y = Math.max(L - hl, 0.001); shaft.position.y = (L - hl) / 2; head.position.y = L - hl / 2;
    g.position.copy(from); g.quaternion.setFromUnitVectors(V3(0, 1, 0), d.normalize()); m.opacity = op; g.visible = op > 0.01; };
  return g;
}
function axesLines(origin, xLen, yLen, yNeg = 0, op = 1) { // thin muted axes like Manim's, drawn into the overlay plane
  const g = new THREE.Group(), m = new THREE.LineBasicMaterial({ color: '#cdbfe6', transparent: true, opacity: op });
  g.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([origin, origin.clone().add(V3(xLen, 0, 0))]), m));
  g.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([origin.clone().add(V3(0, -yNeg, 0)), origin.clone().add(V3(0, yLen, 0))]), m));
  g.mat = m; scene.add(g); return g;
}

// L1 -> M1: the king's walk, laid out in time, stands up into the x–t graph
const WALK = DATA.walk, T_W = WALK[WALK.length - 1][0];
SHOTS.lift_m1 = liftShot(37.7, 5, {
  setup() { this.curve = null; this.ax = axesLines(MU(-2.75 - 3.8, 1.2 - 1.35 + (4 / 11) * 2.7), 7.6 * U, (7 / 11) * 2.7 * U, (4 / 11) * 2.7 * U, 0); },
  async frame(t, a, b) {
    // graph geometry of M1's ax1: 7.6 × 2.7 units centred at (−2.75, 1.2); t 0..33, x −4..7
    const G = (tt, x) => MU(-2.75 - 3.8 + (tt / 33) * 7.6, 1.2 - 1.35 + ((x + 4) / 11) * 2.7);
    const F = (tt, x) => V3(x * 0.8 - 1.0, -2.2 + 0.1, 2.2 - tt * 0.26).applyAxisAngle(V3(1, 0, 0), 0); // on the floor: x across, time going away
    const grow = prog(t, 1.2, 2.4);
    const n = Math.max(2, Math.round(grow * 96));
    const pts = [];
    for (let i = 0; i <= n; i++) {
      const tt = (i / 96) * T_W, x = interp(WALK, tt, 1);
      const m = ease(clamp((b * 1.25) - (i / 96) * 0.25));
      pts.push(lerpV(F(tt, x), G(tt, x), m));
    }
    if (this.curve) { scene.remove(this.curve); this.curve.geometry.dispose(); }
    this.curve = tube(pts, '#7fe3d6', 0.06); this.curve.material.opacity = grow > 0 ? 1 - prog(t, 4.5, 4.85) : 0; scene.add(this.curve);
    this.ax.mat.opacity = prog(t, 3.6, 4.1) * (1 - prog(t, 4.5, 4.85));
    label(W / 2, 110, 'ตำแหน่งของราชา ไล่ตามเวลา', '#7fe3d6', 30, Math.min(prog(t, 1.6, 2.0), 1 - prog(t, 3.0, 3.4)));
    if (b > 0.98) { label(W * 0.36, 1010, 'เส้นทางเดิน + เวลา = กราฟ x–t', '#cdbfe6', 30, Math.min(prog(t, 3.8, 4.1), 1 - prog(t, 4.5, 4.8))); }
  },
});

// L2 -> M2: the displacement arrow lifts off the ground onto a grid and turns to 37°
SHOTS.lift_m2 = liftShot(60.0, 4.8, {
  setup() {
    this.arr = arrow3d('#7fe3d6', 0.09);
    const grid = new THREE.GridHelper(8 * 0.8 * U, 8, '#5c4f7a', '#5c4f7a'); grid.rotation.x = Math.PI / 2; grid.position.copy(MU(-3.2, -0.2)); grid.position.z = -0.02;
    grid.scale.set(1, 1, 6 / 8); grid.material.transparent = true; grid.material.opacity = 0; scene.add(grid); this.grid = grid;
  },
  async frame(t, a, b) {
    const o = MU(-5.6, -1.8), ang = (37 * Math.PI) / 180, L = 6 * 0.8 * U;
    const floorFrom = V3(-2.0, -2.1, 1.0), floorTo = V3(2.8, -2.1, 1.0);
    const k = ease(prog(t, 1.4, 3.8));
    const from = lerpV(floorFrom, o, k), to = lerpV(floorTo, o.clone().add(V3(Math.cos(ang) * L, Math.sin(ang) * L, 0)), k);
    this.arr.set(from, to, prog(t, 0.9, 1.3) * (1 - prog(t, 4.3, 4.6)));
    this.grid.material.opacity = 0.6 * prog(t, 3.2, 3.8) * (1 - prog(t, 4.3, 4.6));
    const [sx, sy] = toScreen(lerpV(from, to, 0.5));
    label(sx, sy - 40, 'ลูกศร displacement ตัวเดิม', '#7fe3d6', 30, Math.min(prog(t, 1.3, 1.7), 1 - prog(t, 2.8, 3.2)));
  },
});

// L3 -> M3: the crate's positions, one dot per half second along the ground (spacing = speed),
// stand up into the v–t graph: each dot rises to the crate's speed at that moment
const CR = DATA.crate;
SHOTS.lift_m3 = liftShot(105.3, 5.2, {
  setup() {
    this.dots = [];
    const geo = new THREE.SphereGeometry(0.07, 12, 8);
    for (let i = 0; i <= 80; i++) { const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: '#ffd43b', transparent: true })); scene.add(m); this.dots.push(m); }
    this.ax = axesLines(MU(-2.75 - 3.8, 0.2 - 1.8), 7.6 * U, 3.6 * U, 0, 0);
  },
  async frame(t, a, b) {
    const G = (tt, v) => MU(-2.75 - 3.8 + (tt / 40) * 7.6, 0.2 - 1.8 + (v / 4) * 3.6);
    const F = (x) => V3(-7 + (x / 53) * 14, -2.05, 1.6);
    this.dots.forEach((d, i) => {
      const tt = i * 0.5, x = interp(CR, tt, 1), v = interp(CR, tt, 2);
      const m = ease(clamp(b * 1.3 - (i / 80) * 0.3));
      d.position.copy(lerpV(F(x), G(tt, v), m));
      d.material.opacity = prog(t, 1.0 + (i / 80) * 1.2, 1.2 + (i / 80) * 1.2) * (1 - prog(t, 4.9, 5.2));
    });
    this.ax.mat.opacity = prog(t, 3.6, 4.1) * (1 - prog(t, 4.9, 5.2));
    label(W / 2, 1010, 'จุดทุก 0.5 s: ห่าง = เร็ว · ชิด = ช้า', '#ffd43b', 32, Math.min(prog(t, 1.8, 2.2), 1 - prog(t, 3.0, 3.4)));
    label(W * 0.36, 1010, 'ความห่างของจุด → ความสูงบนกราฟ v–t', '#cdbfe6', 30, Math.min(prog(t, 3.6, 4.0), 1 - prog(t, 4.8, 5.1)));
  },
});

// L5 -> M5: the seesaw plank and the two weights become the beam diagram
SHOTS.lift_m5 = liftShot(STORY.T_END_CARD - 1.3, 4.8, {
  setup() {
    this.beam = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), mat('#c58b4e', 0.5)); scene.add(this.beam);
    this.piv = new THREE.Mesh(new THREE.ConeGeometry(0.4, 0.55, 3), mat('#c77dff', 0.6)); scene.add(this.piv);
    this.wL = arrow3d('#ff9f43', 0.06); this.wR = arrow3d('#7fe3d6', 0.06);
  },
  async frame(t, a, b) {
    const k = ease(prog(t, 1.4, 3.8));
    const c0 = V3(0, -1.6, 1.2), c1 = MU(-2.9, -0.6).add(V3(0, 0.08 * U, 0));
    const len = lerp(6, 6 * 0.95 * U, k), th = lerp(0.14, 0.16 * U, k), dep = lerp(0.5, 0.02, k);
    const c = lerpV(c0, c1, k);
    this.beam.scale.set(len, th, dep); this.beam.position.copy(c);
    const op = prog(t, 0.9, 1.3) * (1 - prog(t, 4.3, 4.6));
    this.beam.material.transparent = true; this.beam.material.opacity = op;
    this.piv.position.copy(c.clone().add(V3(0, -th / 2 - 0.27, 0))); this.piv.material.transparent = true; this.piv.material.opacity = op;
    const s = len / 6;
    const pL = c.clone().add(V3(-1 * s, th / 2, 0)), pR = c.clone().add(V3(3 * s, th / 2, 0));
    const aOp = prog(t, 2.0, 2.5) * (1 - prog(t, 4.3, 4.6));
    this.wL.set(pL.clone().add(V3(0, lerp(1.6, 2.4, k), 0)), pL, aOp);
    this.wR.set(pR.clone().add(V3(0, lerp(0.55, 0.8, k), 0)), pR, aOp);
    const [lx, ly] = toScreen(pL.clone().add(V3(0, lerp(1.6, 2.4, k) + 0.3, 0))), [rx, ry] = toScreen(pR.clone().add(V3(0, lerp(0.55, 0.8, k) + 0.3, 0)));
    label(lx, ly, 'ราชา 600 N', '#ff9f43', 28, aOp); label(rx, ry, 'ลูกน้อง 200 N', '#7fe3d6', 28, aOp);
  },
});

// O-shots: back from an insert, the next film frame flies in and lands full-screen
function outShot(film, dur = 1.6) {
  return {
    dur, film: { start: film }, cues: [[0.1, 'whoosh']],
    setup() { newScene('bg'); this.plane = new THREE.Mesh(new THREE.PlaneGeometry(19.2, 10.8), new THREE.MeshBasicMaterial({ map: FILMS.start.tex, transparent: true })); scene.add(this.plane); },
    async frame(t) {
      const k = ease(prog(t, 0, dur - 0.15));
      this.plane.position.set(lerp(4, 0, k), lerp(-3, 0, k), lerp(-26, 0, k));
      this.plane.rotation.set(lerp(-0.5, 0, k), lerp(0.45, 0, k), lerp(0.08, 0, k));
      this.plane.material.opacity = prog(t, 0, 0.4);
      setCam(V3(0, 0, FRONT), V3(0, 0, 0));
    },
  };
}
SHOTS.out_m1 = outShot(37.7);
SHOTS.out_m2 = outShot(60.0);

// =====================================================================
window.SHOTS_INFO = Object.fromEntries(Object.entries(SHOTS).map(([k, s]) => [k, { dur: s.dur, film: s.film || {}, cues: s.cues || [] }]));
let current = null;
window.loadShot = async (name) => { current = SHOTS[name]; current.setup(); };
window.renderShot = async (t) => {
  window.FX = { k: [], m: [], e: [], cv: 0, strain: 0, slow: 0 }; window.FX_K = false; OV = '';
  await current.frame(t);
  renderer.render(scene, camera);
  ov.innerHTML = OV;
  return { k: window.FX_K ? window.FX.k : [] };
};
window.READY3D = true;
