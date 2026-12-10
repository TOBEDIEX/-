import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { FPS, DURATION, WIDTH, HEIGHT, LINE_STARTS, BEATS } from '../timeline.js';

// ---------- helpers ----------
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const lerp = (a, b, u) => a + (b - a) * u;
const seg = (t, a, b) => clamp((t - a) / (b - a), 0, 1); // 0..1 progress of t in [a,b]
const smooth = (u) => u * u * (3 - 2 * u);
const easeOut = (u) => 1 - (1 - u) * (1 - u);
function rng(seed) { // mulberry32: deterministic so every render is identical
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let r = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r;
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------- data ----------
const story = await (await fetch('/story.json')).json();
let voice = null;
try { voice = await (await fetch('/audio/lines.json')).json(); } catch { /* no voice yet */ }
const LINES = story.lines.map((l, i) => {
  const v = voice && voice[i];
  const dur = v ? v.duration : 0.9 + l.text.length * 0.07;
  return { ...l, start: LINE_STARTS[i], dur, env: v && v.env };
});

// ---------- renderer / scene ----------
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(1);
renderer.setSize(WIDTH, HEIGHT);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
document.getElementById('stage').prepend(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(50, WIDTH / HEIGHT, 0.1, 400);

function canvasTex(w, h, draw, repeat) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat[0], repeat[1]); }
  t.anisotropy = 4;
  return t;
}

scene.background = canvasTex(4, 256, (g, w, h) => {
  const gr = g.createLinearGradient(0, 0, 0, h);
  gr.addColorStop(0, '#3f8fe8'); gr.addColorStop(0.6, '#9fd2ff'); gr.addColorStop(1, '#ffd6a8');
  g.fillStyle = gr; g.fillRect(0, 0, w, h);
});
scene.fog = new THREE.Fog(0xbfe0ff, 60, 160);

scene.add(new THREE.HemisphereLight(0xcfe8ff, 0xff8a40, 1.1));
const sun = new THREE.DirectionalLight(0xfff1dc, 2.4);
sun.position.set(-18, 30, 22);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -30, right: 30, top: 30, bottom: -30, near: 1, far: 100 });
sun.shadow.bias = -0.0006;
scene.add(sun);
const lavaLights = [new THREE.PointLight(0xff6a10, 90, 30, 1.6), new THREE.PointLight(0xff6a10, 90, 30, 1.6)];
lavaLights[0].position.set(2, 1, 2); lavaLights[1].position.set(12, 1, 2);
lavaLights.forEach((l) => scene.add(l));
const flash = new THREE.PointLight(0xffa040, 0, 25, 1.5);
scene.add(flash);

// ---------- world ----------
const tileTex = (top, line) => canvasTex(64, 64, (g) => {
  g.fillStyle = top; g.fillRect(0, 0, 64, 64);
  g.fillStyle = line; g.fillRect(0, 0, 64, 3); g.fillRect(0, 0, 3, 64);
});
function platform(x0, x1, z0, z1, yBottom, topColor, sideColor) {
  const w = x1 - x0, d = z1 - z0, h = -yBottom;
  const top = new THREE.MeshStandardMaterial({ map: tileTex(topColor, 'rgba(0,0,0,.12)'), roughness: 0.9 });
  top.map.repeat.set(w / 2, d / 2);
  const sideTex = () => {
    const m = new THREE.MeshStandardMaterial({ map: tileTex(sideColor, 'rgba(0,0,0,.18)'), roughness: 1 });
    return m;
  };
  const sx = sideTex(); sx.map.repeat.set(d / 2, h / 2);
  const sz = sideTex(); sz.map.repeat.set(w / 2, h / 2);
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), [sx, sx, top, sx, sz, sz]);
  mesh.position.set((x0 + x1) / 2, yBottom / 2, (z0 + z1) / 2);
  mesh.receiveShadow = true; mesh.castShadow = true;
  scene.add(mesh);
  return mesh;
}
platform(-24, -1, -12, 10, -10, '#5cc049', '#8a5a34');      // start
platform(5, 8, -1.5, 1.5, -12, '#9aa3ad', '#6f7780');       // small stone pillar
platform(20, 34, -12, 10, -10, '#5cc049', '#8a5a34');       // far goal

const LAVA_Y = -1.2;
const lavaTex = canvasTex(256, 256, (g) => {
  g.fillStyle = '#ff4d00'; g.fillRect(0, 0, 256, 256);
  const r = rng(7);
  for (let i = 0; i < 70; i++) {
    const x = r() * 256, y = r() * 256, rad = 8 + r() * 30;
    const gr = g.createRadialGradient(x, y, 0, x, y, rad);
    const hot = r() > 0.45;
    gr.addColorStop(0, hot ? 'rgba(255,214,60,.95)' : 'rgba(150,20,0,.8)');
    gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr;
    for (const dx of [-256, 0, 256]) for (const dy of [-256, 0, 256]) {
      g.save(); g.translate(dx, dy); g.beginPath(); g.arc(x, y, rad, 0, Math.PI * 2); g.fill(); g.restore();
    }
  }
}, [24, 24]);
const lava = new THREE.Mesh(new THREE.PlaneGeometry(240, 240),
  new THREE.MeshStandardMaterial({ map: lavaTex, emissive: 0xffffff, emissiveMap: lavaTex, emissiveIntensity: 0.9 }));
lava.rotation.x = -Math.PI / 2; lava.position.y = LAVA_Y;
scene.add(lava);

const bubbleMat = new THREE.MeshStandardMaterial({ color: 0xffb020, emissive: 0xff7a00, emissiveIntensity: 1.2 });
const bubbles = [];
{
  const r = rng(11);
  for (let i = 0; i < 16; i++) {
    const m = new THREE.Mesh(new THREE.SphereGeometry(0.5, 12, 8), bubbleMat);
    const inGap = i < 8;
    m.userData = { x: inGap ? -0.5 + r() * 5 : 8.5 + r() * 11, z: -6 + r() * 10, phase: r() * 3, period: 1.6 + r() * 1.6 };
    scene.add(m); bubbles.push(m);
  }
}

function tree(x, z, s = 1) {
  const g = new THREE.Group();
  const trunk = new THREE.Mesh(new RoundedBoxGeometry(1, 3, 1, 2, 0.1), new THREE.MeshStandardMaterial({ color: 0x7a4a2a }));
  trunk.position.y = 1.5;
  const leafMat = new THREE.MeshStandardMaterial({ color: 0x3fa34d, roughness: 0.8 });
  const l1 = new THREE.Mesh(new RoundedBoxGeometry(3.6, 2.6, 3.6, 2, 0.2), leafMat); l1.position.y = 4.1;
  const l2 = new THREE.Mesh(new RoundedBoxGeometry(2.2, 1.6, 2.2, 2, 0.2), leafMat); l2.position.y = 5.9;
  [trunk, l1, l2].forEach((m) => { m.castShadow = m.receiveShadow = true; g.add(m); });
  g.position.set(x, 0, z); g.scale.setScalar(s);
  scene.add(g);
}
tree(-17, -7, 1.2); tree(-6, -9, 1); tree(-20, 3, 1.3); tree(26, -6, 1.2); tree(30, 2, 1);

// goal flag on the far platform: always out of reach
{
  const pole = new THREE.Mesh(new THREE.BoxGeometry(0.3, 7, 0.3), new THREE.MeshStandardMaterial({ color: 0xeeeeee }));
  pole.position.set(24, 3.5, -1);
  const flag = new THREE.Mesh(new THREE.BoxGeometry(2.4, 1.5, 0.15), new THREE.MeshStandardMaterial({ color: 0x29c46b }));
  flag.position.set(25.3, 6.2, -1);
  [pole, flag].forEach((m) => { m.castShadow = true; scene.add(m); });
}

const cloudMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1 });
const clouds = [];
{
  const r = rng(3);
  for (let i = 0; i < 9; i++) {
    const g = new THREE.Group();
    for (let k = 0; k < 3; k++) {
      const b = new THREE.Mesh(new RoundedBoxGeometry(4 + r() * 4, 1.6 + r() * 1.2, 3 + r() * 2, 2, 0.5), cloudMat);
      b.position.set(k * 2.6 - 2.6, r() * 0.8, r() * 1.5);
      g.add(b);
    }
    g.userData.x = -50 + r() * 100;
    g.position.set(g.userData.x, 20 + r() * 12, -40 - r() * 30);
    scene.add(g); clouds.push(g);
  }
}

// ---------- faces ----------
const faceCache = new Map();
function faceTex(eyes, mouth) {
  const key = eyes + '|' + mouth;
  if (faceCache.has(key)) return faceCache.get(key);
  const tex = canvasTex(256, 256, (g) => {
    g.fillStyle = '#151515'; g.strokeStyle = '#151515'; g.lineCap = 'round'; g.lineJoin = 'round';
    for (const ex of [85, 171]) {
      g.save();
      if (eyes === 'normal') {
        g.beginPath(); g.ellipse(ex, 105, 15, 22, 0, 0, Math.PI * 2); g.fill();
        g.fillStyle = '#fff'; g.beginPath(); g.arc(ex + 5, 96, 5, 0, Math.PI * 2); g.fill();
      } else if (eyes === 'happy') {
        g.lineWidth = 11; g.beginPath(); g.arc(ex, 116, 18, Math.PI * 1.12, Math.PI * 1.88); g.stroke();
      } else if (eyes === 'half') {
        g.beginPath(); g.ellipse(ex, 112, 15, 12, 0, 0, Math.PI); g.fill();
        g.lineWidth = 8; g.beginPath(); g.moveTo(ex - 22, 110); g.lineTo(ex + 22, 110); g.stroke();
      } else if (eyes === 'wide') {
        g.fillStyle = '#fff'; g.lineWidth = 6;
        g.beginPath(); g.arc(ex, 104, 26, 0, Math.PI * 2); g.fill(); g.stroke();
        g.fillStyle = '#151515'; g.beginPath(); g.arc(ex, 106, 8, 0, Math.PI * 2); g.fill();
      } else if (eyes === 'closed') {
        g.lineWidth = 9; g.beginPath(); g.moveTo(ex - 16, 108); g.lineTo(ex + 16, 108); g.stroke();
      } else if (eyes === 'angry') {
        g.beginPath(); g.ellipse(ex, 110, 14, 19, 0, 0, Math.PI * 2); g.fill();
        g.lineWidth = 9; g.beginPath();
        const s = ex < 128 ? 1 : -1;
        g.moveTo(ex - 22 * s, 78); g.lineTo(ex + 18 * s, 90); g.stroke();
      }
      g.restore();
    }
    g.lineWidth = 11;
    if (mouth === 'smile') { g.beginPath(); g.arc(128, 145, 40, 0.18 * Math.PI, 0.82 * Math.PI); g.stroke(); }
    else if (mouth === 'grin' || mouth === 'grinBig') {
      const r = mouth === 'grin' ? 44 : 52;
      g.beginPath(); g.moveTo(128 - r, 152); g.arc(128, 152, r, 0, Math.PI); g.closePath(); g.fill();
      g.fillStyle = '#fff'; g.fillRect(128 - r + 8, 152, 2 * r - 16, 11);
      g.fillStyle = '#e8505b'; g.beginPath(); g.ellipse(128, 152 + r * 0.72, r * 0.45, r * 0.22, 0, 0, Math.PI * 2); g.fill();
    } else if (mouth === 'smirk') {
      g.beginPath(); g.moveTo(98, 168); g.quadraticCurveTo(140, 176, 166, 150); g.stroke();
    } else if (mouth === 'o') { g.beginPath(); g.ellipse(128, 172, 15, 20, 0, 0, Math.PI * 2); g.fill(); }
    else if (mouth === 'flat') { g.beginPath(); g.moveTo(102, 170); g.lineTo(154, 170); g.stroke(); }
    else if (mouth === 'open' || mouth === 'openBig') {
      const ry = mouth === 'open' ? 15 : 26;
      g.beginPath(); g.ellipse(128, 168, 26, ry, 0, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#e8505b'; g.beginPath(); g.ellipse(128, 168 + ry * 0.5, 14, ry * 0.35, 0, 0, Math.PI * 2); g.fill();
    }
  });
  faceCache.set(key, tex);
  return tex;
}

// ---------- characters ----------
function box(w, h, d, color) {
  const m = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 3, 0.09),
    new THREE.MeshStandardMaterial({ color, roughness: 0.55 }));
  m.castShadow = true; m.receiveShadow = true;
  return m;
}
function limb(x, y, w, color) {
  const pivot = new THREE.Group(); pivot.position.set(x, y, 0);
  const m = box(w, 2, 1, color); m.position.y = -1; pivot.add(m);
  return pivot;
}
function makeChar({ skin, shirt, pants, extras }) {
  const root = new THREE.Group(); root.rotation.order = 'YXZ'; // origin at the feet
  const body = new THREE.Group(); root.add(body);
  const legL = limb(-0.5, 2, 0.98, pants), legR = limb(0.5, 2, 0.98, pants);
  const torso = box(2, 2, 1, shirt); torso.position.y = 3;
  const armL = limb(-1.5, 4, 0.98, skin), armR = limb(1.5, 4, 0.98, skin);
  const head = new THREE.Group(); head.position.y = 4;
  const skull = box(1.3, 1.3, 1.3, skin); skull.position.y = 0.72; head.add(skull);
  const faceMat = new THREE.MeshStandardMaterial({ transparent: true, roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -2 });
  const face = new THREE.Mesh(new THREE.PlaneGeometry(1.12, 1.12), faceMat);
  face.position.set(0, 0.72, 0.66); head.add(face);
  extras(head);
  [legL, legR, torso, armL, armR, head].forEach((p) => body.add(p));
  scene.add(root);
  return { root, body, legL, legR, armL, armR, head, torso, faceMat,
    parts: [legL.children[0], legR.children[0], torso, armL.children[0], armR.children[0], head] };
}

const boy = makeChar({
  skin: 0xf2c84b, shirt: 0x2f6fe0, pants: 0x3a3a4c,
  extras: (head) => {
    const cap = box(1.4, 0.42, 1.4, 0xe23b3b); cap.position.y = 1.36; head.add(cap);
    const brim = box(1.0, 0.12, 0.75, 0xe23b3b); brim.position.set(0, 1.2, -0.95); head.add(brim);
  },
});
const mew = makeChar({
  skin: 0xffd6b0, shirt: 0xff6fa5, pants: 0x7b68c8,
  extras: (head) => {
    const hair = 0x5b3a29;
    const top = box(1.44, 0.46, 1.44, hair); top.position.y = 1.36; head.add(top);
    const back = box(1.44, 1.35, 0.36, hair); back.position.set(0, 0.78, -0.56); head.add(back);
    const bang = box(1.44, 0.28, 0.24, hair); bang.position.set(0, 1.2, 0.6); head.add(bang);
    const bow = box(0.7, 0.4, 0.3, 0xffe14d); bow.position.set(0.5, 1.6, -0.2); head.add(bow);
  },
});

function resetPose(c) {
  for (const p of [c.legL, c.legR, c.armL, c.armR, c.head]) p.rotation.set(0, 0, 0);
  c.body.position.set(0, 0, 0); c.body.scale.set(1, 1, 1);
}
const POSES = {
  idle(c, t) {
    const b = Math.sin(t * 2.2);
    c.armL.rotation.z = -0.07 - b * 0.03; c.armR.rotation.z = 0.07 + b * 0.03;
    c.body.position.y = b * 0.03; c.head.rotation.x = b * 0.03;
  },
  run(c, phase, amp = 1) {
    const s = Math.sin(phase);
    c.legL.rotation.x = s * 1.0 * amp; c.legR.rotation.x = -s * 1.0 * amp;
    c.armL.rotation.x = -s * 1.1 * amp; c.armR.rotation.x = s * 1.1 * amp;
    c.body.position.y = Math.abs(Math.cos(phase)) * 0.25 * amp;
  },
  jump(c) {
    c.armL.rotation.set(-2.7, 0, -0.3); c.armR.rotation.set(-2.7, 0, 0.3);
    c.legL.rotation.x = -0.7; c.legR.rotation.x = 0.5;
  },
  cheer(c, t) {
    const w = Math.sin(t * 13) * 0.25;
    c.armL.rotation.z = -2.6 + w; c.armR.rotation.z = 2.6 - w;
    c.body.position.y = Math.abs(Math.sin(t * 6.5)) * 0.35;
  },
  crossed(c, t) {
    POSES.idle(c, t);
    c.armL.rotation.set(-1.45, 0, 1.0); c.armR.rotation.set(-1.3, 0, -1.0);
  },
  windmill(c, t) {
    c.armL.rotation.set(-t * 16, 0, -0.25); c.armR.rotation.set(-t * 16 + Math.PI, 0, 0.25);
    c.legR.rotation.x = 0.5 + Math.sin(t * 9) * 0.3;
  },
  fistPump(c, t, u) {
    POSES.idle(c, t);
    c.armR.rotation.z = lerp(0.07, 2.7, u) + Math.sin(t * 10) * 0.12 * u;
  },
  facepalm(c, t, u) {
    POSES.idle(c, t);
    c.armL.rotation.set(-1.3, 0, 0.62);
    c.armR.rotation.set(lerp(-1.15, -2.55, u), 0, lerp(-0.62, -0.55, u));
    c.head.rotation.x = 0.25 * u;
  },
};

// mouth openness 0..1 for a speaker at time t (voice envelope if we have it, else a fake flap)
function mouthAt(who, t) {
  for (const l of LINES) {
    if (l.who !== who || t < l.start || t > l.start + l.dur) continue;
    const lt = t - l.start;
    if (l.env) return l.env[Math.min(l.env.length - 1, Math.floor(lt * FPS))] || 0;
    return 0.5 + 0.5 * Math.sin(lt * 22) * Math.sin(lt * 7 + 1);
  }
  return 0;
}
function setFace(c, who, t, eyes, mouth, blinkOffset) {
  const m = mouthAt(who, t);
  if (m > 0.55) mouth = 'openBig'; else if (m > 0.18) mouth = mouth === 'grin' ? 'grin' : 'open';
  if (eyes === 'normal' && ((t + blinkOffset) % 3.3) < 0.12) eyes = 'closed';
  const tex = faceTex(eyes, mouth);
  if (c.faceMat.map !== tex) { c.faceMat.map = tex; c.faceMat.needsUpdate = true; }
}

// ---------- boy timeline ----------
const BOY_START = new THREE.Vector3(-9, 0, 0);
const MEW_POS = new THREE.Vector3(-12, 0, -3);
const yawTo = (from, to) => Math.atan2(to.x - from.x, to.z - from.z);
const YAW_TO_MEW = yawTo(BOY_START, MEW_POS);
const YAW_RIGHT = Math.PI / 2 - 2 * Math.PI; // facing +x, unwrapped so the turn is short
const PILLAR_X = 6.0, EDGE_X = 7.6;

function boyState(t) {
  const c = boy; resetPose(c);
  const r = c.root; r.visible = true;
  r.position.copy(BOY_START); r.rotation.set(0, 0, 0);
  let eyes = 'normal', mouth = 'smile';

  if (t < 3.8) {
    POSES.fistPump(c, t, smooth(seg(t, 1.6, 2.0)) * (1 - smooth(seg(t, 3.1, 3.5))));
    mouth = 'grin';
  } else if (t < 6.5) {
    r.rotation.y = lerp(0, YAW_TO_MEW, smooth(seg(t, 3.8, 4.15)));
    POSES.idle(c, t);
    eyes = t > 6.0 ? 'angry' : 'normal';
    mouth = t > 6.0 ? 'smirk' : 'flat';
  } else if (t < BEATS.jump) {
    const turn = smooth(seg(t, 6.5, 6.75));
    r.rotation.y = lerp(YAW_TO_MEW, YAW_RIGHT, turn);
    const u = seg(t, 6.75, BEATS.jump);
    r.position.x = lerp(BOY_START.x, -1.5, Math.pow(u, 1.6));
    r.position.z = lerp(0, 0, u);
    if (t < 6.75) POSES.idle(c, t); else POSES.run(c, (r.position.x - BOY_START.x) * 1.5 + 0.3);
    eyes = 'angry'; mouth = 'grin';
  } else if (t < BEATS.land) {
    const u = seg(t, BEATS.jump, BEATS.land);
    r.rotation.y = YAW_RIGHT;
    r.position.x = lerp(-1.5, PILLAR_X, u);
    r.position.y = 18 * u * (1 - u);
    r.rotation.x = Math.sin(u * Math.PI) * 0.25;
    POSES.jump(c);
    eyes = 'wide'; mouth = 'grinBig';
  } else if (t < 12.2) {
    r.position.x = PILLAR_X;
    const turn = smooth(seg(t, 9.3, 9.6));
    r.rotation.y = lerp(YAW_RIGHT, -Math.PI / 2, turn);
    const squash = 1 - 0.22 * Math.sin(seg(t, BEATS.land, 9.25) * Math.PI);
    c.body.scale.set(2 - squash, squash, 2 - squash);
    if (t < 9.6) POSES.idle(c, t); else POSES.cheer(c, t);
    eyes = t < 9.6 ? 'wide' : 'happy'; mouth = 'grin';
  } else if (t < BEATS.fall) {
    r.rotation.y = -Math.PI / 2;
    const u = seg(t, 12.2, 13.0);
    r.position.x = lerp(PILLAR_X, EDGE_X, smooth(u));
    if (t < 13.0) {
      POSES.run(c, -u * 7, 0.5); eyes = 'happy'; mouth = 'smile';
    } else {
      POSES.windmill(c, t);
      r.rotation.x = -0.18 - 0.14 * Math.sin(t * 12);
      eyes = 'wide'; mouth = 'o';
    }
  } else if (t < BEATS.splash) {
    const u = seg(t, BEATS.fall, BEATS.splash);
    r.rotation.y = -Math.PI / 2;
    r.rotation.x = -1.5 * u * u - 0.18;
    r.position.x = EDGE_X + 1.4 * u * u;
    r.position.y = -0.9 * u * u * u;
    POSES.windmill(c, t);
    eyes = 'wide'; mouth = 'openBig';
  } else {
    r.visible = false; // pieces take over
  }
  setFace(c, 'boy', t, eyes, mouth, 0.4);
}

// pieces of the boy after he hits the lava
const pieces = [];
{
  boyState(BEATS.splash - 1e-4);
  boy.root.visible = true;
  scene.updateMatrixWorld(true);
  const r = rng(42);
  for (const part of boy.parts) {
    const clone = part.clone(true);
    part.matrixWorld.decompose(clone.position, clone.quaternion, clone.scale);
    clone.userData = {
      p0: clone.position.clone(), q0: clone.quaternion.clone(),
      v: new THREE.Vector3((r() - 0.3) * 5, 4 + r() * 4, (r() - 0.5) * 5),
      w: new THREE.Vector3(r() * 8 - 4, r() * 8 - 4, r() * 8 - 4),
    };
    clone.visible = false;
    scene.add(clone); pieces.push(clone);
  }
}
const SPLASH_AT = new THREE.Vector3(11, LAVA_Y, 0);
const sparks = [];
{
  const r = rng(99);
  const mats = [0xffd23a, 0xff7a00, 0xff3d00].map((c) => new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 1.5 }));
  for (let i = 0; i < 46; i++) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.35, 0.35), mats[i % 3]);
    const a = r() * Math.PI * 2, s = 2 + r() * 5;
    m.userData = { v: new THREE.Vector3(Math.cos(a) * s, 6 + r() * 7, Math.sin(a) * s), life: 0.9 + r() * 0.8 };
    m.visible = false; scene.add(m); sparks.push(m);
  }
  const smokeMat = new THREE.MeshStandardMaterial({ color: 0x555555, transparent: true, opacity: 0.8 });
  for (let i = 0; i < 10; i++) {
    const m = new THREE.Mesh(new RoundedBoxGeometry(1.4, 1.4, 1.4, 2, 0.4), smokeMat.clone());
    m.userData = { smoke: true, v: new THREE.Vector3((r() - 0.5) * 2, 2.5 + r() * 2, (r() - 0.5) * 2), life: 2.2 };
    m.visible = false; scene.add(m); sparks.push(m);
  }
}
const tmpQ = new THREE.Quaternion(), tmpE = new THREE.Euler();
function piecesState(t) {
  const dt = t - BEATS.splash;
  for (const p of pieces) {
    p.visible = dt >= 0 && dt < 2.5;
    if (!p.visible) continue;
    const { p0, q0, v, w } = p.userData;
    p.position.set(p0.x + v.x * dt, p0.y + v.y * dt - 0.5 * 11 * dt * dt, p0.z + v.z * dt);
    tmpE.set(w.x * dt, w.y * dt, w.z * dt);
    p.quaternion.copy(q0).multiply(tmpQ.setFromEuler(tmpE));
  }
  for (const s of sparks) {
    const { v, life, smoke } = s.userData;
    s.visible = dt >= 0 && dt < life;
    if (!s.visible) continue;
    const k = dt / life;
    if (smoke) {
      s.position.set(SPLASH_AT.x + v.x * dt, SPLASH_AT.y + 0.5 + v.y * dt, SPLASH_AT.z + v.z * dt);
      s.scale.setScalar(0.6 + k * 2.2);
      s.material.opacity = 0.75 * (1 - k);
    } else {
      s.position.set(SPLASH_AT.x + v.x * dt, SPLASH_AT.y + v.y * dt - 0.5 * 16 * dt * dt, SPLASH_AT.z + v.z * dt);
      s.scale.setScalar(1 - k);
      s.rotation.set(dt * 6, dt * 4, 0);
    }
  }
  flash.position.set(SPLASH_AT.x, 1.5, SPLASH_AT.z + 1);
  flash.intensity = dt >= 0 ? 400 * Math.exp(-dt * 4) : 0;
}

// ---------- mew timeline ----------
const MEW_TO_BOY = yawTo(MEW_POS, BOY_START);
const MEW_TO_PILLAR = yawTo(MEW_POS, new THREE.Vector3(PILLAR_X, 0, 0));
function mewState(t) {
  const c = mew; resetPose(c);
  c.root.position.copy(MEW_POS);
  c.root.rotation.set(0, lerp(MEW_TO_BOY, MEW_TO_PILLAR, smooth(seg(t, 8.2, 8.7))), 0);
  let eyes = 'half', mouth = 'smirk';
  if (t > 16.9) POSES.facepalm(c, t, smooth(seg(t, 16.9, 17.3)));
  else POSES.crossed(c, t);
  if (t > 8.2 && t < 14.6) { eyes = 'normal'; mouth = t > 12.9 ? 'o' : 'flat'; }
  if (t >= 14.6) { eyes = 'half'; mouth = 'flat'; }
  if (t > 16.9) eyes = 'closed';
  setFace(c, 'mew', t, eyes, mouth, 1.7);
}

// ---------- camera shots ----------
const look = new THREE.Vector3();
function shot(t) {
  const bx = boy.root.position.x;
  if (t < 3.8) {
    const u = seg(t, 0, 3.8);
    camera.position.set(-9 + 2.4, 4.9, lerp(10.5, 8.5, easeOut(u)));
    look.set(-9.3, 3.8, 0);
  } else if (t < 6.5) {
    const u = seg(t, 3.8, 6.5);
    const d = new THREE.Vector3().subVectors(BOY_START, MEW_POS).setY(0).normalize();
    const perp = new THREE.Vector3(d.z, 0, -d.x);
    camera.position.copy(BOY_START).addScaledVector(d, lerp(5.4, 4.6, u)).addScaledVector(perp, 2.6).setY(6.2);
    look.set(MEW_POS.x, 4.0, MEW_POS.z);
  } else if (t < 9.6) {
    const x = clamp(bx, -9, PILLAR_X) + 1.2;
    const jy = boy.root.position.y;
    camera.position.set(x, 5.5 + jy * 0.6, 17 + jy * 1.2);
    look.set(x + 0.5, 2.4 + jy * 0.85, 0);
  } else if (t < 12.2) {
    const u = seg(t, 9.6, 12.2);
    camera.position.set(lerp(-2.2, -1.2, u), 5.8, lerp(5.2, 4.4, u));
    look.set(PILLAR_X, 3.9, 0);
  } else if (t < 15.6) {
    const u = seg(t, 12.2, 15.6);
    camera.position.set(7.0, lerp(5.8, 7.0, u), lerp(12.5, 15, u));
    look.set(9.0, lerp(2.6, 0.8, u), 0);
    const dt = t - BEATS.splash;
    if (dt > 0) {
      const a = 0.35 * Math.exp(-dt * 5);
      camera.position.x += Math.sin(t * 61) * a; camera.position.y += Math.cos(t * 47) * a;
    }
  } else {
    const u = seg(t, 15.6, 18.4);
    const dir = new THREE.Vector3(Math.sin(MEW_TO_PILLAR), 0, Math.cos(MEW_TO_PILLAR));
    camera.position.copy(MEW_POS).addScaledVector(dir, lerp(8.6, 7.6, u)).setY(6.6);
    camera.position.z += 0.8;
    look.set(MEW_POS.x, 4.1, MEW_POS.z);
  }
  camera.lookAt(look);
}

// ---------- overlay ----------
const $ = (id) => document.getElementById(id);
const WHO = { boy: ['บอย', '#2f6fe0'], mew: ['มิว', '#ff4f93'] };
function overlay(t) {
  const line = LINES.find((l) => t >= l.start - 0.05 && t <= l.start + l.dur + 0.35);
  if (line) {
    $('who').textContent = WHO[line.who][0];
    $('who').style.background = WHO[line.who][1];
    $('txt').textContent = line.text;
    const pop = seg(t, line.start - 0.05, line.start + 0.1);
    $('sub').style.opacity = 1;
    $('sub').style.transform = `scale(${0.85 + 0.15 * easeOut(pop)})`;
  } else $('sub').style.opacity = 0;

  const fell = t >= BEATS.splash + 0.25;
  $('cnt').textContent = fell ? '11' : '10';
  const pop = fell ? Math.exp(-(t - BEATS.splash - 0.25) * 6) : 0;
  $('cnt').style.transform = `scale(${1 + pop * 0.9})`;
  $('cnt').style.color = pop > 0.1 ? '#ff4d2e' : '#ffcf3a';
  $('hud').style.opacity = t < BEATS.endFade ? 1 : 0;

  $('fade').style.opacity = seg(t, BEATS.endFade, BEATS.endFade + 0.4);
  $('end').style.opacity = seg(t, BEATS.endFade + 0.5, BEATS.endFade + 0.9);
}

// ---------- frame ----------
function renderAt(t) {
  boyState(t); piecesState(t); mewState(t);
  lavaTex.offset.set(t * 0.03, t * 0.017);
  for (const b of bubbles) {
    const { x, z, phase, period } = b.userData;
    const k = ((t + phase) % period) / period;
    b.position.set(x, LAVA_Y + k * 0.4, z);
    b.scale.setScalar(k < 0.85 ? 0.2 + k * 0.9 : (1 - k) * 6);
  }
  for (const c of clouds) c.position.x = c.userData.x + t * 0.6;
  shot(t);
  overlay(t);
  renderer.render(scene, camera);
}

await document.fonts.ready;
window.renderAt = renderAt;
window.TIMING = { FPS, DURATION };
window.ready = true;

// open in a browser without ?render to preview in real time
if (!location.search.includes('render')) {
  const t0 = performance.now();
  const loop = () => { renderAt(((performance.now() - t0) / 1000) % DURATION); requestAnimationFrame(loop); };
  loop();
}
