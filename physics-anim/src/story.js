// "ราชากับกล่องฟักทอง" — a wordless physics short (vectors, forces, equilibrium, motion).
// The king discovers the physics by doing things; physics labels react to him. No narration, no text boxes.
// Deterministic: renderFrame(t). One pumpkin crate throughout: m = 20 kg, g = 10 m/s²,
// static friction max = 60 N (μs = 0.3), kinetic friction = 40 N (μk = 0.2).
// Every motion of the crate comes from simulate(): the numbers on screen are the numbers that move it.

const W = 1920, H = 1080, FPS = 30;
const CREDIT = ''; // e.g. 'จัดทำโดย ชื่อ-นามสกุล ม.4/1 เลขที่ 1' -> shown on the end card

// ---------- helpers (also used by the shared character files) ----------
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const prog = (t, a, b) => clamp((t - a) / (b - a));
const easeOutCubic = (x) => 1 - Math.pow(1 - x, 3);
const easeInCubic = (x) => x * x * x;
const easeInOut = (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
const easeOutBack = (x) => { const c1 = 1.9, c3 = c1 + 1; return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2); };
const TAU = Math.PI * 2;
const lerp = (a, b, x) => a + (b - a) * x;
const fmt = (x, d = 1) => (Math.abs(x) < 0.5 * Math.pow(10, -d) ? 0 : x).toFixed(d);
const pulse = (t, a, b) => Math.sin(prog(t, a, b) * Math.PI); // 0 -> 1 -> 0 over [a, b]

// trapezoid walk: accelerate, cruise, decelerate (u in 0..1 -> 0..1)
function walkEase(u, r = 0.15) {
  const vm = 1 / (1 - r);
  if (u < r) return (vm * u * u) / (2 * r);
  if (u < 1 - r) return vm * (u - r / 2);
  return 1 - (vm * (1 - u) * (1 - u)) / (2 * r);
}
const EASE = { lin: (u) => u, io: easeInOut, walk: walkEase, out: easeOutCubic, in: easeInCubic, back: easeOutBack, hold: (u) => (u < 1 ? 0 : 1) };
// keyframe track: [[time, value, ease-into-this-key], ...]; values may be numbers or arrays
function track(keys) {
  return (t) => {
    if (t <= keys[0][0]) return keys[0][1];
    for (let i = 1; i < keys.length; i++) {
      if (t <= keys[i][0]) {
        const a = keys[i - 1], b = keys[i], e = EASE[b[2] || 'io']((t - a[0]) / (b[0] - a[0]));
        return Array.isArray(a[1]) ? a[1].map((v, j) => lerp(v, b[1][j], e)) : lerp(a[1], b[1], e);
      }
    }
    return keys[keys.length - 1][1];
  };
}

// ---------- physics ----------
const M = 20, G = 10, FS_MAX = 60, FK = 40;
// 1-D crate on a floor with static/kinetic friction. F(t): applied force (N, signed). Samples at dt.
function simulate(F, t0, t1, x0, v0 = 0, dt = 1 / 600, stopWhen = null) {
  const out = { t0, dt, x: [], v: [], f: [], F: [], net: [] };
  let x = x0, v = v0;
  for (let t = t0; t <= t1 + dt; t += dt) {
    const Fa = F(t, v);
    let f, a;
    if (Math.abs(v) < 1e-9) {
      if (Math.abs(Fa) <= FS_MAX) { f = -Fa; a = 0; v = 0; } // static: friction matches the push
      else { f = -Math.sign(Fa) * FK; a = (Fa + f) / M; }
    } else {
      f = -Math.sign(v) * FK; a = (Fa + f) / M;
    }
    out.x.push(x); out.v.push(v); out.f.push(f); out.F.push(Fa); out.net.push(Fa + f);
    const vNew = v + a * dt;
    if (v !== 0 && Math.sign(vNew) !== Math.sign(v)) { x += (v * v) / (2 * Math.abs(a)) * Math.sign(v); v = 0; } // came to rest this step
    else { x += (v + vNew) / 2 * dt; v = vNew; }
  }
  out.at = (t) => {
    const i = clamp(Math.round((t - t0) / dt), 0, out.x.length - 1);
    return { x: out.x[i], v: out.v[i], f: out.f[i], F: out.F[i], net: out.net[i] };
  };
  return out;
}

// ================= TIMELINE =================
// Act 1  0–38    distance vs displacement
// Act 2  38–60   a vector is something you can hold: size + direction
// Act 3  60–82   static friction: pushing harder, ΣF stays 0, until 60 N
// Act 4  82–106  constant velocity when ΣF = 0; a push changes v and it stays; letting go stops it
// Act 5  106–T6  top view: two helpers pull 30 N + 40 N, tip-to-tail = 50 N, still < 60 N; the king adds 30 N
// Act 6  T6–END  the crate slides toward a cliff; slow motion; predicted stop point; the king holds it back

// ---- Act 1–2: the king's walk (metres) ----
// walks 6 m right, turns, walks 9 m left (past the flag to -3 m), then 7 m right to +4 m for Act 2
const kingWalkX = track([[0, 0], [4.5, 0], [10, 6, 'walk'], [16.5, 6], [18, 6], [25, -3, 'walk'], [32, -3], [36.8, 4, 'walk'], [60, 4], [66, 10.68, 'walk']]);
const kingFace = track([[0, 1], [16.7, 1], [17.5, -1], [32.1, -1], [32.7, 1]]); // +1 faces right, -1 faces left (Act 1–2)
const DIST = []; // cumulative distance walked, sampled every 1/60 s up to 38 s
{ let d = 0, px = kingWalkX(0); for (let i = 0; i <= 38 * 60; i++) { const x = kingWalkX(i / 60); d += Math.abs(x - px); px = x; DIST.push(d); } }
const distAt = (t) => DIST[clamp(Math.round(t * 60), 0, DIST.length - 1)];
// the walk split into straight legs (one per direction): [startTime, startX]
const LEGS = [];
{ let dir = 0, px = kingWalkX(0);
  for (let i = 1; i <= 38 * 60; i++) { const t = i / 60, x = kingWalkX(t), d = Math.sign(Math.round((x - px) * 1e6));
    if (d !== 0 && d !== dir) { LEGS.push([t - 1 / 60, px]); dir = d; } px = x; } }
const T_CROSS = (() => { for (let t = 18; t < 25; t += 1 / 600) if (kingWalkX(t) < 0) return t; return 22; })(); // passes the flag going left

// ---- Act 3–4: pushing the crate (crate starts at x = 12 m; king's hands reach 1.12 m behind its centre) ----
const CRATE0 = 12, REACH = 1.32, PULL = 1.7; // hands-to-crate-centre when pushing; rope length when pulling
const pushF = track([[66, 0], [67.5, 20], [70.5, 20, 'hold'], [72, 40], [74.5, 40, 'hold'], [77.5, 60], [79.5, 60, 'hold'], [80.3, 66, 'io'], [81.3, 40, 'io'],
  [88, 40, 'hold'], [88.6, 55], [90.4, 55, 'hold'], [91, 40], [99.6, 40, 'hold'], [100, 0]]);
const SIM_A = simulate((t) => pushF(t), 60, 106, CRATE0);
const crateA = (t) => (t < 60 ? { x: CRATE0, v: 0, f: 0, F: 0, net: 0 } : SIM_A.at(t));
const tBreak = (() => { for (let t = 66; t < 82; t += 1 / 600) if (SIM_A.at(t).v > 0) return t; return 80; })();
const tRest = (() => { for (let t = 100; t < 106; t += 1 / 600) if (SIM_A.at(t).v === 0) return t; return 101; })();

// ---- Act 5: top view. u = direction of the resultant (53° north of east) ----
const T5 = 106, U = [0.6, 0.8];
const kPush5 = track([[129, 0], [131.5, 30]]);
let tLetGo = 0;
const SIM_T = simulate((t, v) => {
  if (tLetGo && t >= tLetGo) return 0;
  if (!tLetGo && v >= 5) { tLetGo = t; return 0; } // everyone loses grip at 5 m/s
  return 50 + kPush5(t);
}, 112, 150, 0);
const T6 = tLetGo + 0.6; // crossfade to the side view
const crateT = (t) => (t < 112 ? { x: 0, v: 0, f: 0, F: 0, net: 0 } : SIM_T.at(t));

// ---- Act 6: side view at the cliff, in its own clock τ (slow motion) ----
const V6 = SIM_T.at(T6).v, TAU_P = 0.5, SLOW = 0.25;
const SIM_C = simulate((tau, v) => (tau >= TAU_P && v > 0 ? -20 * clamp((tau - TAU_P) / 0.05) : 0), 0, 4, 0, V6, 1 / 4000);
const TAU_STOP = (() => { for (let q = TAU_P; q < 4; q += 1 / 4000) if (SIM_C.at(q).v === 0) return q; return 2; })();
const X_STOP = SIM_C.at(TAU_STOP).x;
const EDGE = X_STOP + 0.5 + 0.08; // the cliff edge: the crate's front face stops 8 cm short
const FRICTION_ONLY_STOP = V6 * V6 / (2 * FK / M); // where it would have stopped without the king
const slowStartU = 0.3, slowEndU = slowStartU + (TAU_STOP - slowStartU) / SLOW;
function tauAt(t) { // real time -> physics time for act 6
  const u = t - T6;
  if (u < slowStartU) return u;
  if (u < slowEndU) return slowStartU + (u - slowStartU) * SLOW;
  return TAU_STOP + (u - slowEndU);
}
const crateC = (t) => (t < T6 ? { x: 0, v: V6, f: -FK, F: 0, net: -FK } : SIM_C.at(Math.min(tauAt(t), 4)));
const T6_STOP = T6 + slowEndU;
const T_END_CARD = T6_STOP + 22, T_END = T_END_CARD + 12;

// ================= DRAWING KIT =================
const PPM = 100;      // world px per metre (side and top views)
const KSC = 0.178;    // king scale: about 1.8 m tall
const FN = 2;         // world px per newton for force arrows
const GROUND_Y = 820; // screen y of the ground line at camera y = 0

const BASE_DEFS = `<defs>${DEFS.replace(/<\/?defs>/g, '')}${KING_DEFS}
  <linearGradient id="nightSky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#070712"/><stop offset="1" stop-color="#1d1433"/></linearGradient>
  <pattern id="wood" width="40" height="40" patternUnits="userSpaceOnUse"><rect width="40" height="40" fill="#b9793e"/><path d="M0 13 H40 M0 27 H40" stroke="#94592a" stroke-width="3"/></pattern>
  <radialGradient id="vign" cx="50%" cy="50%" r="75%"><stop offset="0.55" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity="0.75"/></radialGradient>
  <radialGradient id="lamp" r="50%"><stop offset="0" stop-color="#ffcf70" stop-opacity="0.55"/><stop offset="1" stop-color="#ffcf70" stop-opacity="0"/></radialGradient>
</defs>`;

const STARS = Array.from({ length: 140 }, (_, i) => [(i * 7919) % W, (i * 4513) % 760, 1 + (i % 3) * 0.7, i]);
function sky(t, parallaxX = 0) {
  let s = `<rect width="${W}" height="${H}" fill="url(#nightSky)"/>`;
  for (const [x, y, r, i] of STARS) s += `<circle cx="${(((x - parallaxX * 0.03) % W) + W) % W}" cy="${y}" r="${r}" fill="#fff" opacity="${(0.35 + 0.35 * Math.sin(t * 1.3 + i)).toFixed(2)}"/>`;
  s += `<circle cx="1600" cy="150" r="70" fill="#f2ecd8" opacity="0.85"/><circle cx="1625" cy="135" r="62" fill="#0d0b1c" opacity="0.25"/>`;
  return s;
}

function lbl(x, y, text, color = '#f4efe6', size = 30, anchor = 'middle', op = 1) {
  if (op <= 0.01) return '';
  return `<text x="${x}" y="${y}" font-size="${size}" fill="${color}" text-anchor="${anchor}" opacity="${op.toFixed(3)}" style="paint-order:stroke;stroke:#0b0816;stroke-width:${size * 0.22}px;stroke-linejoin:round;font-weight:500;letter-spacing:1px">${text}</text>`;
}

function capBar(text, color, op, y = 1010) {
  if (op <= 0.01) return '';
  const w = text.length * 19 + 80;
  return `<rect x="${W / 2 - w / 2}" y="${y - 46}" width="${w}" height="64" rx="32" fill="#0b0816" opacity="${(0.72 * op).toFixed(3)}"/>` + lbl(W / 2, y, text, color, 32, 'middle', op);
}

function vec(x1, y1, x2, y2, color, op = 1, w = 7, dashed = false) {
  const dx = x2 - x1, dy = y2 - y1, len = Math.hypot(dx, dy);
  if (len < 1.5 || op <= 0.01) return '';
  const ux = dx / len, uy = dy / len, hl = Math.min(26, len * 0.5), hw = 15;
  const bx = x2 - ux * hl, by = y2 - uy * hl;
  return `<g opacity="${op.toFixed(3)}"><line x1="${x1}" y1="${y1}" x2="${bx}" y2="${by}" stroke="${color}" stroke-width="${w}" stroke-linecap="round" ${dashed ? 'stroke-dasharray="14 10"' : ''}/>
    <path d="M ${x2} ${y2} L ${bx - uy * hw} ${by + ux * hw} L ${bx + uy * hw} ${by - ux * hw} Z" fill="${color}"/></g>`;
}

function emote(x, y, ch, op) {
  if (op <= 0.01) return '';
  if (window.FX) FX.e.push([ch, op]);
  const sc = easeOutBack(clamp(op * 1.4));
  return `<g transform="translate(${x} ${y}) scale(${sc})" opacity="${clamp(op * 2)}"><circle r="30" fill="#fff" stroke="#0b0816" stroke-width="4"/><text y="13" font-size="40" text-anchor="middle" fill="#0b0816" font-weight="800">${ch}</text></g>`;
}

// boots peek out under the cloak; phase drives the steps
function boots(phase, walking) {
  let s = '';
  for (const side of [-1, 1]) {
    const ph = phase + (side > 0 ? Math.PI : 0);
    const dx = walking ? Math.sin(ph) * 70 : 0, lift = walking ? Math.max(0, Math.cos(ph)) * 34 : 0;
    s += `<g transform="translate(${side * 78 + dx} ${-lift})"><path d="M -48 978 L 30 978 L 34 1000 Q 70 1004 74 1022 L -50 1022 Z" fill="#17101a" stroke="#000" stroke-width="7" stroke-linejoin="round"/>
      <rect x="-30" y="984" width="34" height="14" rx="3" fill="none" stroke="#D4A017" stroke-width="5"/></g>`;
  }
  return s;
}

// the king in world px: feet at (x, y). st = {lean, crouch, phase, walking, hop, flip, ...king opts}
function kingW(x, y, st) {
  const sq = 1 - (st.crouch || 0) * 0.25;
  const bob = st.walking ? -Math.abs(Math.sin(st.phase || 0)) * 7 : 0;
  if (window.FX) FX.k.push([st.phase || 0, st.walking ? 1 : 0]); // sound-effect probe
  return `<g transform="translate(${x} ${y + bob - (st.hop || 0)}) rotate(${st.lean || 0}) scale(${KSC * (st.face !== undefined ? Math.sign(st.face || 1) * Math.max(Math.abs(st.face), 0.3) : st.flip ? -1 : 1)} ${KSC * sq}) translate(0 -1022)">` +
    boots(st.phase || 0, st.walking) + king(st) + '</g>';
}
// local king coords (head centre = 0,0; feet = 1022) -> world px, ignoring lean
const kingLocalToWorld = (kx, ky, lx, ly, crouch = 0) => [kx + lx * KSC, ky + (ly - 1022) * KSC * (1 - crouch * 0.25)];
const worldToKingLocal = (kx, ky, wx, wy) => [(wx - kx) / KSC, (wy - ky) / KSC + 1022];

function crateW(x, y, size = 100, wobble = 0) {
  const h = size / 2;
  let s = `<g transform="translate(${x} ${y}) rotate(${wobble})">`;
  // pumpkins on top
  for (const [px, r] of [[-26, 20], [4, 24], [32, 19]]) s += `<g transform="translate(${px} ${-size - r * 0.6})"><ellipse rx="${r}" ry="${r * 0.8}" fill="#F7892A" stroke="#1d0d00" stroke-width="3"/><rect x="-3" y="${-r * 0.8 - 8}" width="6" height="10" fill="#6B8E23"/></g>`;
  s += `<rect x="${-h}" y="${-size}" width="${size}" height="${size}" rx="5" fill="url(#wood)" stroke="#3d220c" stroke-width="5"/>
    <path d="M ${-h} ${-size} L ${h} 0 M ${h} ${-size} L ${-h} 0" stroke="#7a4a1e" stroke-width="6" opacity="0.55"/>
    <text x="0" y="${-size / 2 + 9}" font-size="24" text-anchor="middle" fill="#fff3dc" style="paint-order:stroke;stroke:#3d220c;stroke-width:5px">20 kg</text></g>`;
  return s;
}

// little pumpkin helper with legs and pixel eyes; dir = facing
function minion(x, y, sc, st = {}) {
  const ph = st.phase || 0, hop = st.walking ? Math.abs(Math.sin(ph)) * 12 : 0;
  if (window.FX) FX.m.push([ph, st.walking ? 1 : 0]);
  let s = `<g transform="translate(${x} ${y - hop}) scale(${sc * (st.flip ? -1 : 1)} ${sc}) rotate(${st.lean || 0} 0 -50)">`;
  for (const side of [-1, 1]) s += `<rect x="${side * 18 - 6 + (st.walking ? Math.sin(ph + (side > 0 ? 3.14 : 0)) * 8 : 0)}" y="-22" width="12" height="24" rx="5" fill="#17101a"/>`;
  s += `<ellipse cx="0" cy="-58" rx="50" ry="42" fill="#E46A10" stroke="#1d0d00" stroke-width="5"/>
    <path d="M -18 -96 Q -26 -58 -18 -20 M 18 -96 Q 26 -58 18 -20" fill="none" stroke="#B54A08" stroke-width="4"/>
    <rect x="-5" y="-112" width="10" height="18" fill="#6B8E23" stroke="#1d0d00" stroke-width="3"/>`;
  const e = st.eyes || 'o';
  const eye = (ex) => (e === 'x' ? `<path d="M ${ex - 7} -71 l 14 14 m 0 -14 l -14 14" stroke="#FFE45C" stroke-width="5"/>` :
    e === '>' ? `<path d="M ${ex - 8} -72 l 14 7 l -14 7" fill="none" stroke="#FFE45C" stroke-width="5"/>` : `<rect x="${ex - 7}" y="-72" width="14" height="14" fill="#FFE45C"/>`);
  s += `<g filter="url(#glow)">${eye(-16)}${eye(16)}<rect x="-12" y="-46" width="24" height="7" fill="#FFE45C"/></g></g>`;
  return s;
}

function rope(x1, y1, x2, y2, sag = 0) {
  const mx = (x1 + x2) / 2, my = (y1 + y2) / 2 + sag;
  return `<path d="M ${x1} ${y1} Q ${mx} ${my} ${x2} ${y2}" fill="none" stroke="#c9a27a" stroke-width="5"/>`;
}

function sparkles(x, y, p, n = 10, color = '#FFE45C') {
  if (p <= 0 || p >= 1) return '';
  let s = '';
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU + i, r = easeOutCubic(p) * (60 + (i % 3) * 30);
    s += `<circle cx="${x + Math.cos(a) * r}" cy="${y + Math.sin(a) * r}" r="${6 * (1 - p)}" fill="${color}"/>`;
  }
  return s;
}

// side-view world wrapper: camera {x (m), y (px), z}
function sideCam(cam, inner) {
  return `<g transform="translate(${W / 2} ${GROUND_Y + (cam.y || 0)}) scale(${cam.z}) translate(${-cam.x * PPM} 0)">${inner}</g>`;
}

function sideGround(x0m, x1m, edgeM = null) {
  const x0 = x0m * PPM, x1 = (edgeM ?? x1m) * PPM;
  let s = `<rect x="${x0}" y="0" width="${x1 - x0}" height="700" fill="#cfc8bb"/><rect x="${x0}" y="0" width="${x1 - x0}" height="6" fill="#efe9de"/>`;
  if (edgeM !== null) {
    s += `<path d="M ${x1} 0 L ${x1 + 30} 140 L ${x1 - 10} 300 L ${x1 + 20} 700 L ${x1} 700 Z" fill="#a39d92"/>`;
  }
  return s;
}

function lantern(xm) {
  const x = xm * PPM;
  return `<circle cx="${x}" cy="-200" r="90" fill="url(#lamp)"/><rect x="${x - 4}" y="-200" width="8" height="200" fill="#2b2238"/>
    <g transform="translate(${x} -205)"><ellipse rx="22" ry="18" fill="#F7892A" stroke="#1d0d00" stroke-width="3"/><g filter="url(#glow)"><rect x="-10" y="-6" width="6" height="6" fill="#FFE45C"/><rect x="4" y="-6" width="6" height="6" fill="#FFE45C"/><rect x="-8" y="4" width="16" height="4" fill="#FFE45C"/></g></g>`;
}

function hills(camXm, t) {
  const off = -((camXm * PPM * 0.15) % 2400);
  let s = '';
  for (let k = -1; k < 2; k++) {
    const o = off + k * 2400;
    s += `<path d="M ${o} ${GROUND_Y} Q ${o + 400} ${GROUND_Y - 200} ${o + 900} ${GROUND_Y - 110} T ${o + 2400} ${GROUND_Y - 90} V ${GROUND_Y} Z" fill="#241a3a"/>`;
    s += `<g transform="translate(${o + 1500} ${GROUND_Y - 330})" fill="#2e2348"><rect x="0" y="60" width="180" height="200"/><rect x="-40" y="0" width="70" height="260"/><rect x="150" y="0" width="70" height="260"/><path d="M -40 0 L -5 -60 L 30 0 Z M 150 0 L 185 -60 L 220 0 Z"/><rect x="70" y="120" width="40" height="60" fill="#ffcf70" opacity="0.5"/></g>`;
  }
  return s;
}

// ================= ACT 1–4 (side view, world A) =================
function actSide(t) {
  const c = crateA(t);
  FX.cv = c.v; FX.strain = c.v === 0 && t > 66 && t < 100 ? c.F / 60 : 0;
  const pushing = t >= 66 && t < 100.1;
  // ---- king position ----
  let kx = t < 66 ? kingWalkX(t) : t < 100.1 ? c.x - REACH : crateA(100.1).x - REACH;
  const kxPrev = t < 66 ? kingWalkX(t - 1 / 30) : t < 100.1 ? crateA(t - 1 / 30).x - REACH : kx;
  const speed = (kx - kxPrev) * 30;
  const walking = Math.abs(speed) > 0.05;
  const st = { t, eyes: 'happy', mouth: 0, phase: (t < 66 ? (t <= 38 ? distAt(t) : distAt(38) + Math.abs(kx - 4)) : c.x) * TAU * 0.85, walking };
  st.eyeDX = walking ? Math.sign(speed) * 16 : 0;
  let em = null; // [char, opacity]

  // ---- Act 1 acting ----
  if (t < 4.5) { st.eyeDX = Math.sin(t * 1.6) * 18; st.eyes = 'happy'; }
  if (t >= 10 && t < 16.5) {
    st.eyeDY = 16; st.eyes = 'round';
    em = ['!', pulse(t, 10.2, 11.4)];
    const cr = clamp(prog(t, 11.2, 11.9) - prog(t, 14.2, 14.9));
    st.crouch = cr; st.lean = cr * 18;
    if (cr > 0.5) st.armR = [330 + Math.sin(t * 9) * 20, 900, [60, 0]]; // poking the ruler
    if (t > 14.9) { st.armR = [200, -140, [150, -40]]; st.eyes = 'round'; st.eyesR = 'squint'; em = ['?', pulse(t, 15, 16.5)]; st.eyeDY = 0; }
  }
  if (t >= 16.6 && t < 17.7) st.hop = pulse(t, 16.7, 17.5) * 26; // turns around with a little hop
  if (t >= 18.5 && t < 25) {
    st.eyes = 'round'; st.eyeDY = -12; // looks up at the shrinking displacement arrow while walking back
    if (t < T_CROSS) em = ['?', pulse(t, 19, 21.5)];
    else { em = ['!', pulse(t, T_CROSS, T_CROSS + 1.4)]; st.eyes = 'wow'; }
  }
  if (t >= 27 && t < 32) {
    st.eyeDY = 18; st.eyes = 'round';
    if (t > 28.6) { st.eyeDX = 18; st.eyeDY = 4; }
    if (t > 30.2) { st.armL = [-360, 160, [-40, -60]]; st.armR = [360, 160, [40, -60]]; st.eyes = 'tired'; em = ['?', pulse(t, 30.2, 32.5)]; } // shrug
  }
  if (t < 40) { // face the way he walks: eyes are in his local frame, so mirror them when he faces left
    const f = kingFace(t);
    st.face = f;
    if (f < 0) st.eyeDX = -(st.eyeDX || 0);
    if (walking) st.lean = (st.lean || 0) + Math.sign(speed) * 5;
  }
  // ---- Act 2: the vector in his hands ----
  let held = null; // {cx, cy, len(m), ang(deg), labelOp}
  if (t >= 36.5 && t < 60) {
    st.eyeDY = -16; st.eyes = 'round';
    if (t < 39.5) em = ['!', pulse(t, 37.2, 38.8)];
    const hopP = pulse(t, 39.4, 40.2);
    st.hop = hopP * 60;
    if (t >= 40) {
      const ang = track([[42, 0], [44.2, 45], [46.2, 90], [48.2, 180], [50.2, 360]])(t);
      const mag = track([[50.5, 4], [53.5, 6, 'io']])(t);
      const lift = track([[40, 0], [41, 1]])(t);
      const [hx, hy] = [kx * PPM, -268];
      held = { cx: lerp(2 * PPM, hx, lift), cy: lerp(-310, hy, lift), mag, ang, len: lerp(4 * PPM, mag * 34, lift) };
      st.eyes = t > 54 ? 'happy' : t > 50.5 ? 'wow' : 'round';
      const ur = (ang * Math.PI) / 180, hl = held.len / 2;
      const tip = [held.cx + Math.cos(ur) * hl, held.cy - Math.sin(ur) * hl], tail = [held.cx - Math.cos(ur) * hl, held.cy + Math.sin(ur) * hl];
      const yk = 0;
      const lr = worldToKingLocal(kx * PPM, yk, tip[0], tip[1]), ll = worldToKingLocal(kx * PPM, yk, tail[0], tail[1]);
      if (t < 57.5) { st.armR = [lr[0], lr[1], [80, 30]]; st.armL = [ll[0], ll[1], [-80, 30]]; st.handsFront = true; }
      st.eyeDY = -14;
    }
    if (t >= 57.5) { // toss
      st.armR = [240 + 120 * pulse(t, 57.5, 58.2), -380, [60, -40]];
      st.eyeDX = 18; st.eyeDY = -6;
      if (t > 58.6) { st.eyes = 'round'; st.eyeDY = 0; }
    }
  }
  // ---- Act 3–4: pushing ----
  if (t >= 60 && t < 66) { st.eyes = 'happy'; if (t < 61.5) em = ['!', pulse(t, 60, 61.5)]; }
  if (pushing) {
    const strain = clamp((c.F - 20) / 40);
    st.armL = [400, 330, [60, -20]]; st.armR = [460, 360, [60, -20]];
    st.lean = 6 + strain * 8 + (c.v > 0 ? 6 : 0);
    st.eyes = strain > 0.6 && c.v === 0 ? 'angry' : c.v === 0 ? 'squint' : 'happy';
    st.heat = c.v === 0 ? strain * 0.5 : 0;
    st.walking = c.v > 0.02;
    if (c.v === 0) st.tilt = Math.sin(t * 40) * strain * 2;
    if (t > tBreak && t < tBreak + 0.7) { st.lean = 20; st.eyes = 'wow'; em = ['!', pulse(t, tBreak, tBreak + 1.2)]; }
    if (t > 88 && t < 91) { st.eyes = 'angry'; st.lean = 16; }
    if (t > 91 && t < 95) { st.eyes = 'wow'; em = ['!', pulse(t, 91.3, 93)]; }
    if (t > 96.5) { st.eyes = 'tired'; }
  }
  if (t >= 100.1) {
    const sit = prog(t, 101.6, 102.4);
    st.eyes = 'tired'; st.crouch = sit * 1.6; st.lean = -sit * 6;
    st.armL = [-300, 700, [-60, 0]]; st.armR = [300, 700, [60, 0]];
    if (t > 102.6) em = ['…', pulse(t, 102.6, 104)];
    if (t > 104) { em = ['♪', pulse(t, 104, 106)]; st.eyes = 'happy'; st.mouthShape = ['.#.', '#.#', '.#.']; }
  }

  // ---- camera ----
  const camX = track([[0, 2], [4.5, 2.5], [10.5, 4.8], [11.5, 5.6], [14.5, 5.6], [16.5, 4.6], [19, 3.4], [25, 0.2], [28, 1.2], [32, 1.2], [36.8, 4.2], [40, 4], [57, 4], [60, 6.5], [64, 10.2], [67, 11.2]])(t);
  const camZ = track([[0, 1.25], [10.4, 1.15], [11.8, 1.9], [14.4, 1.9], [16.5, 1.05], [25, 1.0], [27, 0.72], [32, 0.72], [36.8, 1.15], [39.5, 1.55], [56, 1.55], [58.5, 1.05], [62.5, 0.62], [65.5, 0.62], [67.5, 1.1], [80, 1.1], [82, 1.0]])(t);
  const follow = prog(t, 66, 68);
  const cam = { x: lerp(camX, c.x + 1.6, follow), z: camZ, y: track([[0, 0], [11.4, 0], [11.8, -120], [14.4, -120], [16, 0], [39.5, 0], [40.5, 160], [56, 160], [58, 0]])(t) };
  if (t >= 100.1) { cam.x = lerp(c.x + 1.6, kx, prog(t, 101, 103)); cam.z = lerp(1.0, 1.6, prog(t, 101, 103.5)); cam.y = lerp(0, 120, prog(t, 101, 103.5)); }

  // ---- world ----
  let w = sideGround(-30, 70);
  for (let m = -14; m <= 70; m += 7) w += lantern(m + 0.5);
  // start flag
  w += `<line x1="0" y1="0" x2="0" y2="-120" stroke="#f4efe6" stroke-width="4"/><path d="M 0 -120 L 46 -106 L 0 -92 Z" fill="#e63946"/>`;
  w += lbl(-12, -100, 'จุดเริ่มต้น', '#f4efe6', 24, 'end', prog(t, 4.5, 5.5) * (1 - prog(t, 58, 60)));

  // distance (Act 1): every leg of the walk is laid out under the ground, one row per leg, so going back adds a new row
  const rOp = prog(t, 4.6, 5.4) * (1 - prog(t, 58, 60));
  if (rOp > 0 && t < 60) {
    const tt = Math.min(t, 38);
    const legs = LEGS.filter((l) => l[0] <= tt).map((l, i, arr) => [l[1], i + 1 < arr.length ? arr[i + 1][1] : kingWalkX(tt)]);
    if (!legs.length) legs.push([0, 0]);
    const ink = '#1a1426';
    let r = `<g opacity="${rOp.toFixed(3)}">`, lo = 0, hi = 0;
    legs.forEach(([x0, x1], i) => {
      const y = 26 + i * 26, a = x0 * PPM, b = x1 * PPM, dir = Math.sign(x1 - x0) || 1;
      lo = Math.min(lo, a, b); hi = Math.max(hi, a, b);
      r += `<line x1="${a}" y1="${y - 10}" x2="${a}" y2="${y + 10}" stroke="${ink}" stroke-width="4"/>`;
      if (Math.abs(b - a) > 30) r += vec(a, y, b, y, ink, 1, 5);
      for (let m = 1; m < Math.abs(x1 - x0); m++) r += `<line x1="${a + dir * m * PPM}" y1="${y - 7}" x2="${a + dir * m * PPM}" y2="${y + 7}" stroke="${ink}" stroke-width="3"/>`;
    });
    r += '</g>';
    const parts = legs.map(([x0, x1]) => Math.abs(x1 - x0));
    const d = parts.reduce((p, q) => p + q, 0);
    const bigR = t > 27 && t < 33 ? 1.45 : 1;
    const txt = parts.length > 1 ? `ระยะทาง  ${parts.map((q) => (Math.abs(q - Math.round(q)) < 0.05 ? q.toFixed(0) : q.toFixed(1))).join(' + ')} = ${fmt(d)} m` : `ระยะทาง  ${fmt(d)} m`;
    const ly = 26 + legs.length * 26 + 40 * bigR;
    w += r + lbl((lo + hi) / 2, ly, txt, ink, 30 * bigR, 'middle', rOp).replace('stroke:#0b0816', 'stroke:#cfc8bb');
    w += lbl((lo + hi) / 2, ly + 44 * bigR, 'สเกลาร์ · มีแต่ขนาด · เดินไปทางไหนก็บวกเพิ่ม', '#5a4f6e', 26 * bigR, 'middle', rOp * prog(t, 30.2, 31)).replace('stroke:#0b0816', 'stroke:#cfc8bb');
  }
  // displacement arrow above (Act 1) -> lifted into his hands (Act 2): from the flag straight to where he is now
  const dOp = prog(t, 16.6, 17.4);
  if (dOp > 0 && !held && t < 40) {
    const disp = kingWalkX(t), x = disp * PPM, y = -310;
    const col = disp < -0.05 ? '#ff9ec7' : '#7fe3d6';
    if (Math.abs(x) > 3) w += vec(0, y, x, y, col, dOp, 7);
    else w += `<circle cx="0" cy="${y}" r="9" fill="${col}" opacity="${dOp}"/>`;
    w += `<line x1="0" y1="${y - 20}" x2="0" y2="${y + 20}" stroke="${col}" stroke-width="4" opacity="${dOp}"/>`;
    const big = t > 27 && t < 33 ? 1.45 : 1;
    const sign = disp >= 0.05 ? '+' : disp <= -0.05 ? '−' : '';
    const dirTxt = disp >= 0.05 ? ' (ขวา)' : disp <= -0.05 ? ' (ซ้าย)' : '';
    w += lbl(x / 2, y - 30, `การกระจัด  ${sign}${fmt(Math.abs(disp))} m${dirTxt}`, col, 30 * big, 'middle', dOp);
    w += lbl(x / 2, y - 30 - 44 * big, 'เวกเตอร์ · มีขนาดและทิศทาง', '#a8efe6', 26 * big, 'middle', dOp * prog(t, 30.6, 31.4));
  }
  if (held) {
    const ur = (held.ang * Math.PI) / 180, hl = held.len / 2;
    const tip = [held.cx + Math.cos(ur) * hl, held.cy - Math.sin(ur) * hl], tail = [held.cx - Math.cos(ur) * hl, held.cy + Math.sin(ur) * hl];
    let a = vec(tail[0], tail[1], tip[0], tip[1], '#7fe3d6', 1, 8);
    let thr = ((held.ang % 360) + 360) % 360;
    const lop = prog(t, 41.5, 42.2);
    let fly = '';
    if (t >= 57.8) { // thrown: flies up-right, spins, bursts
      const p = prog(t, 57.8, 59.2);
      const fx = held.cx + p * 420, fy = held.cy - p * 380 + p * p * 160;
      a = p < 1 ? `<g transform="translate(${fx - held.cx} ${fy - held.cy}) rotate(${p * 540} ${held.cx} ${held.cy})" opacity="${1 - p * 0.3}">${a}</g>` : '';
      fly = sparkles(held.cx + 420, held.cy - 220, prog(t, 59.2, 60), 12, '#7fe3d6');
    }
    w += a + fly;
    if (t < 57.8) {
      w += lbl(held.cx, held.cy - 110, `ขนาด ${fmt(held.mag)} m`, '#7fe3d6', 30, 'middle', lop);
      w += lbl(held.cx, held.cy - 72, `ทิศ ${Math.round(thr)}°`, '#a8efe6', 28, 'middle', lop);
    }
  }
  // the crate
  const wob = t > tBreak && t < tBreak + 0.6 ? Math.sin((t - tBreak) * 30) * 3 * (1 - prog(t, tBreak, tBreak + 0.6)) : 0;
  w += crateW(c.x * PPM, 0, 100, wob);
  // vertical forces while the camera is wide (Act 3 opening)
  const vOp = pulse(t, 62.2, 67.6) > 0 ? clamp(pulse(t, 62.2, 67.6) * 2.2) : 0;
  if (vOp > 0) {
    const cx = c.x * PPM;
    w += vec(cx + 14, -50, cx + 14, -50 + 200 * FN, '#c77dff', vOp, 7) + lbl(cx + 40, 300, 'น้ำหนัก W = mg = 200 N', '#c77dff', 46, 'start', vOp);
    w += vec(cx - 14, -50, cx - 14, -50 - 200 * FN, '#74c0fc', vOp, 7) + lbl(cx - 40, -400, 'แรงปฏิกิริยา N = 200 N', '#74c0fc', 46, 'end', vOp);
    w += lbl(cx, -520, 'แนวดิ่ง: N = W  →  ΣF = 0', '#f4efe6', 50, 'middle', vOp * prog(t, 64, 64.8));
  }
  // horizontal forces on the crate
  if (t >= 66.5 && t < 103) {
    const cx = c.x * PPM, op = prog(t, 66.5, 67.2) * (1 - prog(t, 102, 103));
    if (c.F > 0.5) w += vec(cx, -55, cx + c.F * FN, -55, '#ff9f43', op) + lbl(cx + c.F * FN + 12, -70, `แรงผลัก ${Math.round(c.F)} N`, '#ff9f43', 28, 'start', op);
    const fl = Math.abs(c.f);
    if (fl > 0.5) {
      const name = c.v === 0 ? (fl >= 59.5 ? 'แรงเสียดทานสถิตสูงสุด' : 'แรงเสียดทานสถิต') : 'แรงเสียดทานจลน์';
      w += vec(cx, -8, cx - fl * FN, -8, '#ff6b6b', op) + lbl(cx - fl * FN - 12, 50, `${name} ${Math.round(fl)} N`, '#ff6b6b', 28, 'end', op).replace('stroke:#0b0816', 'stroke:#cfc8bb').replace('fill="#ff6b6b"', 'fill="#c92a2a"');
    }
    const net = c.net;
    let netTxt = Math.abs(net) < 0.5 ? 'ΣF = 0' : `ΣF = ${net > 0 ? '+' : '−'}${Math.round(Math.abs(net))} N`;
    w += lbl(cx, -250, netTxt, Math.abs(net) < 0.5 ? '#8ce99a' : '#ffd43b', 34, 'middle', op);
    if (Math.abs(net) >= 0.5) w += vec(cx, -215, cx + net * FN * 1.2, -215, '#ffd43b', op, 6);
    // velocity
    if (c.v > 0.01 || t > tBreak) {
      w += vec(cx, -300, cx + c.v * 120, -300, '#4dd4ff', op, 6) + lbl(cx, -330, `v = ${fmt(c.v)} m/s`, '#4dd4ff', 30, 'middle', op);
    }
    // one-line discoveries
    w += lbl(cx, -420, 'ผลักแรงขึ้น แรงเสียดทานก็โตตาม · กล่องยังนิ่ง', '#f4efe6', 28, 'middle', clamp(pulse(t, 70.5, 77) * 2.5));
    w += lbl(cx, -420, 'แรงผลัก = แรงเสียดทาน → ΣF = 0 → ความเร็วคงที่', '#f4efe6', 28, 'middle', clamp(pulse(t, 83.5, 88) * 2.5));
    w += lbl(cx, -420, 'ΣF ≠ 0 → ความเร็วเพิ่มขึ้น', '#f4efe6', 28, 'middle', clamp(pulse(t, 88.7, 91) * 3));
    w += lbl(cx, -420, 'กลับมา ΣF = 0 → ความเร็วไม่ลด คงที่ที่ค่าใหม่ (กฎข้อ 1 ของนิวตัน)', '#f4efe6', 28, 'middle', clamp(pulse(t, 91.6, 97.5) * 2.5));
    w += lbl(cx, -420, 'ปล่อยมือ: เหลือแรงเสียดทาน → ΣF ≠ 0 → ช้าลงจนหยุด', '#f4efe6', 28, 'middle', clamp(pulse(t, 100, 103) * 2.5));
  }
  // the king
  const kY = 0;
  w += kingW(kx * PPM, kY, st);
  const [ex, ey] = kingLocalToWorld(kx * PPM, kY, 0, -300, st.crouch || 0);
  if (em) w += emote(ex + 60, ey - 10 - (st.hop || 0), em[0], em[1]);
  if (st.heat > 0.3) w += sparkles(kx * PPM + 40, ey + 40, (t * 1.5) % 1, 5, '#74c0fc');

  // ---- compose ----
  let s = sky(t, cam.x * PPM) + hills(cam.x, t) + sideCam(cam, w);
  // act titles: tiny, elegant
  const cards = [[0.5, 'ระยะทาง กับ การกระจัด'], [38.2, 'เวกเตอร์'], [60.2, 'แรง และ สมดุล'], [82.2, 'แรงลัพธ์ กับ การเคลื่อนที่']];
  for (const [at, txt] of cards) s += lbl(60, 70, txt, '#cdbfe6', 30, 'start', clamp(pulse(t, at, at + 4.5) * 3));
  s += capBar('การกระจัด = วัดจากจุดเริ่มต้นถึงตัวราชา · ขวา = บวก', '#a8efe6', clamp(pulse(t, 17.2, 19.2) * 3));
  s += capBar('เดินกลับทางซ้าย: ระยะทางเพิ่ม แต่การกระจัดลดลง (ยังอยู่ขวาของธง)', '#f4efe6', clamp(pulse(t, 19.4, T_CROSS - 0.1) * 3));
  s += capBar('เลยธงไปทางซ้าย → การกระจัดติดลบ', '#ff9ec7', clamp(pulse(t, T_CROSS + 0.1, 26.5) * 3));
  s += capBar('เวกเตอร์ = ขนาด + ทิศทาง', '#a8efe6', clamp(pulse(t, 54, 58) * 3));
  return s;
}

// ================= ACT 5 (top view) =================
function actTop(t) {
  const c = crateT(t);
  FX.cv = c.v; FX.strain = c.v === 0 && t > 110 && t < 131 ? 0.5 : 0;
  const cp = [c.x * U[0] * PPM, -c.x * U[1] * PPM]; // crate centre in world px (y up = north)
  const cam = { x: cp[0] + 80, y: cp[1] - 40, z: track([[106, 0.8], [110, 1.0], [126, 1.0], [128.5, 1.2]])(t) };
  const gx = -(((cam.x % 120) + 120) % 120), gy = -(((cam.y % 120) + 120) % 120);
  let s = `<rect width="${W}" height="${H}" fill="#2a2140"/>`;
  for (let x = gx - 120; x < W + 120; x += 120) s += `<line x1="${x + (W / 2) % 120}" y1="0" x2="${x + (W / 2) % 120}" y2="${H}" stroke="#3a2f57" stroke-width="2"/>`;
  for (let y = gy - 120; y < H + 120; y += 120) s += `<line x1="0" y1="${y + (H / 2) % 120}" x2="${W}" y2="${y + (H / 2) % 120}" stroke="#3a2f57" stroke-width="2"/>`;
  let w = '';
  const K = 3.2; // px per newton (top view)
  // helpers: A east, B north; they hop in, then hold ropes
  const aIn = easeOutCubic(prog(t, 107, 109.5)), bIn = easeOutCubic(prog(t, 107.8, 110.3));
  const letGo = t >= tLetGo;
  const trip = prog(t, tLetGo, tLetGo + 0.4);
  const A = [cp[0] + lerp(900, 250, aIn) + (letGo ? -trip * 60 : 0), cp[1]];
  const B = [cp[0], cp[1] + lerp(-800, -250, bIn) + (letGo ? trip * 60 : 0)];
  const pullA = t >= 110 && !letGo, pullB = t >= 112 && !letGo;
  if (t >= 109.5 && !letGo) w += rope(cp[0] + 55, cp[1], A[0] - 40, A[1] - 30, 0);
  if (t >= 110.3 && !letGo) w += rope(cp[0], cp[1] - 55, B[0], B[1] + 10, 0);
  // crate (top view: box with pumpkins seen from above)
  w += `<g transform="translate(${cp[0]} ${cp[1]})"><rect x="-55" y="-55" width="110" height="110" rx="6" fill="url(#wood)" stroke="#3d220c" stroke-width="5"/>
    ${[[-22, -20], [20, -18], [0, 18]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="20" fill="#F7892A" stroke="#1d0d00" stroke-width="3"/><rect x="${x - 3}" y="${y - 3}" width="6" height="6" fill="#6B8E23"/>`).join('')}</g>`;
  // forces from the crate centre
  const fa = pullA ? 30 * prog(t, 110, 110.6) : 0, fb = pullB ? 40 * prog(t, 112, 112.6) : 0;
  const kp = !letGo ? kPush5(t) : 0;
  const applied = [fa + kp * U[0], fb + kp * U[1]];
  const fr = c.v === 0 ? [-applied[0], -applied[1]] : [-FK * U[0], -FK * U[1]];
  const opF = 1 - prog(t, tLetGo + 0.2, tLetGo + 0.5);
  w += vec(cp[0], cp[1], cp[0] + fa * K, cp[1], '#ff9f43', opF * (fa > 0.5 ? 1 : 0)) + lbl(cp[0] + fa * K * 0.55, cp[1] + 44, '30 N', '#ff9f43', 30, 'middle', opF * prog(t, 110.4, 110.9));
  const bMoved = track([[118.5, 0], [121.5, 1]])(t); // the king carries the 40 N vector to the tip of the 30 N one
  const ghostB = bMoved > 0 ? 0.35 : 1;
  w += vec(cp[0], cp[1], cp[0], cp[1] - fb * K, '#ffd166', opF * ghostB * (fb > 0.5 ? 1 : 0)) + lbl(cp[0] - 50, cp[1] - fb * K * 0.55, '40 N', '#ffd166', 30, 'end', opF * (bMoved > 0 ? 0 : 1) * prog(t, 112.4, 112.9));
  let carried = null;
  if (bMoved > 0 && t < tLetGo + 0.5) {
    const ox = cp[0] + lerp(0, 30 * K, bMoved), oy = cp[1] + Math.sin(bMoved * Math.PI) * -60;
    carried = [ox, oy];
    w += vec(ox, oy, ox, oy - 40 * K, '#ffd166', opF) + lbl(ox + 50, oy - 20 * K, '40 N', '#ffd166', 30, 'start', opF * prog(t, 121.5, 122));
  }
  const rOp = prog(t, 122.2, 123) * opF;
  if (rOp > 0) {
    w += vec(cp[0], cp[1], cp[0] + 30 * K, cp[1] - 40 * K, '#69db7c', rOp, 8);
    w += lbl(cp[0] + 15 * K - 70, cp[1] - 20 * K - 20, 'แรงลัพธ์ 50 N', '#69db7c', 32, 'end', rOp);
    w += `<path d="M ${cp[0] + 70} ${cp[1]} A 70 70 0 0 0 ${cp[0] + 70 * 0.6} ${cp[1] - 70 * 0.8}" fill="none" stroke="#69db7c" stroke-width="4" opacity="${rOp}"/>` + lbl(cp[0] + 100, cp[1] - 30, '53°', '#69db7c', 26, 'start', rOp);
  }
  // friction (opposes the applied total while static)
  const frL = Math.hypot(fr[0], fr[1]);
  if (frL > 0.5) w += vec(cp[0], cp[1], cp[0] + fr[0] * K, cp[1] - fr[1] * K, '#ff6b6b', opF) +
    lbl(cp[0] + fr[0] * K - 20, cp[1] - fr[1] * K + 50, `แรงเสียดทาน ${Math.round(frL)} N`, '#ff6b6b', 28, 'end', opF);
  if (kp > 0.5) w += vec(cp[0] - U[0] * 150, cp[1] + U[1] * 150, cp[0] - U[0] * 150 + kp * U[0] * K, cp[1] + U[1] * 150 - kp * U[1] * K, '#ff9f43', opF) +
    lbl(cp[0] - U[0] * 150 + kp * U[0] * K + 30, cp[1] + U[1] * 150 - kp * U[1] * K + 10, `ราชาผลัก ${Math.round(kp)} N`, '#ff9f43', 28, 'start', opF);
  if (c.v > 0.01) w += vec(cp[0] + 80, cp[1] - 140, cp[0] + 80 + c.v * U[0] * 60, cp[1] - 140 - c.v * U[1] * 60, '#4dd4ff', 1, 6) + lbl(cp[0] + 140, cp[1] - 170, `v = ${fmt(c.v)} m/s`, '#4dd4ff', 28, 'start');
  // the helpers (drawn as seen from above: just their bodies)
  const strain = pullA || pullB ? Math.sin(t * 30) * 3 : 0;
  w += minion(A[0], A[1] + 40, 0.9, { walking: aIn < 1, phase: t * 12, lean: letGo ? 70 * trip : pullA ? 18 + strain : 0, eyes: letGo ? 'x' : pullA ? '>' : 'o' });
  w += minion(B[0], B[1], 0.9, { walking: bIn < 1, phase: t * 12, lean: letGo ? -70 * trip : 0, eyes: letGo ? 'x' : pullB ? '>' : 'o' });
  // the king walks in, carries the 40 N vector, then pushes along the resultant
  const kStart = [cp[0] - 700, cp[1] + 380];
  const kAtArrow = [cp[0] - 40, cp[1] + 60];
  const kCarry = [cp[0] + 30 * K - 60, cp[1] - 20 * K + 80];
  const kPush = [cp[0] - U[0] * 150 - 40, cp[1] + U[1] * 150 + 90];
  const kp5 = track([[115, kStart], [118, kAtArrow, 'walk'], [121.5, kCarry, 'walk'], [126, kCarry], [129, kPush, 'walk']])(t);
  const ks = { t, eyes: 'happy', phase: t * 7, walking: (t > 115 && t < 118) || (t > 118.5 && t < 121.5) || (t > 126 && t < 129) };
  let em = null;
  if (t > 118 && t < 118.6) em = ['?', 1];
  if (t > 115.5 && t < 118) { ks.eyes = 'round'; em = ['?', pulse(t, 116, 118.4)]; }
  if (t > 118.5 && t < 121.5) { ks.armR = [200, -330, [60, -40]]; ks.armL = [-200, -330, [-60, -40]]; ks.eyeDY = -12; }
  if (t > 123 && t < 126) { ks.eyes = 'round'; em = ['!', pulse(t, 125, 126.5)]; }
  if (t > 129 && !letGo) { ks.armL = [330, 300, [60, -20]]; ks.armR = [400, 340, [60, -20]]; ks.lean = 22; ks.eyes = c.v > 0 ? 'happy' : 'angry'; ks.walking = c.v > 0.05; ks.phase = c.x * TAU; }
  let kx = kp5[0], ky = kp5[1];
  if (t > 129) { kx = kPush[0]; ky = kPush[1]; } // rides along behind the crate
  if (letGo) { // stays where he lost his grip, falling flat
    const xl = crateT(tLetGo).x;
    kx = xl * U[0] * PPM - U[0] * 150 - 40; ky = -xl * U[1] * PPM + U[1] * 150 + 90;
    ks.lean = 80 * trip; ks.eyes = 'round'; ks.walking = false;
  }
  if (t >= 113) {
    w += kingW(kx, ky, ks);
    if (em) w += emote(kx + 60, ky - 230, em[0], em[1]);
  }
  s += `<g transform="translate(${W / 2} ${H / 2}) scale(${cam.z}) translate(${-cam.x} ${-cam.y})">${w}</g>`;
  s += compassMini(1780, 130);
  s += lbl(60, 70, 'มองจากด้านบน · การรวมเวกเตอร์ของแรง', '#cdbfe6', 30, 'start', clamp(pulse(t, 106.5, 111) * 3));
  s += capBar('หางต่อหัว: แรงลัพธ์ = √(30² + 40²) = 50 N', '#69db7c', clamp(pulse(t, 122.5, 126.5) * 3));
  s += capBar('แต่ 50 N < 60 N (แรงเสียดทานสถิตสูงสุด) → ยังไม่ขยับ', '#f4efe6', clamp(pulse(t, 126.5, 129.5) * 3));
  s += capBar('รวม 80 N > 60 N → ขยับ! ΣF = 80 − 40 = 40 N → a = ΣF/m = 2 m/s²', '#ffd43b', clamp(pulse(t, 130, tLetGo + 0.3) * 3));
  return s;
}
function compassMini(x, y) {
  return `<g transform="translate(${x} ${y})" opacity="0.85"><circle r="56" fill="none" stroke="#cdbfe6" stroke-width="3"/><path d="M 0 -44 L 10 0 L 0 44 L -10 0 Z" fill="#cdbfe6"/>${lbl(0, -66, 'N', '#cdbfe6', 26)}${lbl(80, 9, 'E', '#cdbfe6', 26)}</g>`;
}

// ================= ACT 6 (the cliff) =================
function actCliff(t) {
  const c = crateC(t), tau = tauAt(t), u = t - T6;
  const slow = u > slowStartU && u < slowEndU;
  FX.cv = c.v; FX.slow = slow ? 1 : 0;
  const stopped = t >= T6_STOP;
  // after it stops: pumpkin falls (u2 since stop), then the king pushes it back home
  const u2 = t - T6_STOP;
  const home = u2 > 10 ? 1.0 * (u2 - 10) * clamp((u2 - 10) / 1) : 0; // walk it back at ~1 m/s
  const cx = c.x - home;
  const cam = { x: track([[T6, 0.6], [T6 + 1.2, 1.4], [T6_STOP, X_STOP + 0.2], [T6_STOP + 1.5, EDGE - 0.1], [T6_STOP + 5, EDGE - 0.1], [T6_STOP + 6.5, EDGE - 1.2], [T6_STOP + 10, EDGE - 1.5]])(t),
    z: track([[T6, 1.0], [T6 + 1.2, 1.15], [T6_STOP, 1.15], [T6_STOP + 1.5, 4.2], [T6_STOP + 4.5, 4.2], [T6_STOP + 6, 1.05]])(t),
    y: track([[T6_STOP, 0], [T6_STOP + 1.5, 120], [T6_STOP + 4.5, 120], [T6_STOP + 6, 0]])(t) };
  if (u2 > 10) { cam.x = lerp(EDGE - 1.5, cx - 1.2, prog(u2, 10, 11.5)); cam.z = 1.0; cam.y = 0; }
  let w = sideGround(-80, 0, EDGE);
  for (let m = -70; m < EDGE - 2; m += 7) w += lantern(m + 3.5);
  // the castle at home (far left)
  w += `<g transform="translate(${-26 * PPM} 0)" fill="#3a2d5c"><rect x="-200" y="-420" width="400" height="420"/><rect x="-260" y="-560" width="120" height="560"/><rect x="140" y="-560" width="120" height="560"/><path d="M -260 -560 L -200 -660 L -140 -560 Z M 140 -560 L 200 -660 L 260 -560 Z"/><rect x="-50" y="-160" width="100" height="160" rx="50" fill="#ffcf70" opacity="0.75"/></g>`;
  // predicted stopping point (ghost crate)
  if (c.v > 0.01 && u > 0.15) {
    const a = (FK + Math.abs(c.F)) / M, pred = c.x + (c.v * c.v) / (2 * a);
    const over = pred + 0.5 > EDGE;
    const col = over ? '#ff6b6b' : '#8ce99a';
    w += `<rect x="${pred * PPM - 50}" y="-100" width="100" height="100" fill="none" stroke="${col}" stroke-width="4" stroke-dasharray="10 8" opacity="0.9"/>`;
    w += `<line x1="${c.x * PPM}" y1="-50" x2="${pred * PPM - 50}" y2="-50" stroke="${col}" stroke-width="3" stroke-dasharray="6 8" opacity="0.7"/>`;
    w += lbl(pred * PPM, -130, over ? 'จุดหยุด: ตกหน้าผา!' : 'จุดหยุดใหม่', col, 28);
    w += lbl(pred * PPM, -165, `s = v²/2a = ${fmt(pred - c.x, 2)} m`, col, 24);
  }
  // crate + forces
  const fallP = prog(u2, 3.2, 4.6); // one pumpkin rolls off the top and falls
  w += crateW(cx * PPM, 0, 100);
  if (!stopped || u2 < 9) {
    const op = 1 - prog(u2, 1, 1.5);
    const k = cx * PPM;
    w += vec(k, -8, k - FK * FN, -8, '#ff6b6b', op * (c.v > 0.01 ? 1 : 0)) + lbl(k - FK * FN - 10, 50, 'แรงเสียดทาน 40 N', '#c92a2a', 26, 'end', op * (c.v > 0.01 ? 1 : 0)).replace('stroke:#0b0816', 'stroke:#cfc8bb');
    if (Math.abs(c.F) > 0.5) w += vec(k, -55, k + c.F * FN, -55, '#ff9f43', op) + lbl(k - 20, -140, `ราชาดึงรั้ง ${Math.round(Math.abs(c.F))} N`, '#ff9f43', 26, 'end', op);
    if (c.v > 0.01) {
      w += vec(k, -300, k + c.v * 120, -300, '#4dd4ff', op, 6) + lbl(k, -330, `v = ${fmt(c.v)} m/s`, '#4dd4ff', 28, 'middle', op);
      w += lbl(k, -240, `ΣF = −${Math.round(FK + Math.abs(c.F))} N   a = −${fmt((FK + Math.abs(c.F)) / M)} m/s²`, '#ffd43b', 28, 'middle', op);
    }
  }
  // the gap ruler at the edge
  const gOp = prog(u2, 1.4, 2) * (1 - prog(u2, 5, 5.6));
  if (gOp > 0) {
    const a = (X_STOP + 0.5) * PPM, b = EDGE * PPM;
    w += `<g opacity="${gOp}"><line x1="${a}" y1="-20" x2="${b}" y2="-20" stroke="#f4efe6" stroke-width="2"/><line x1="${a}" y1="-28" x2="${a}" y2="-12" stroke="#f4efe6" stroke-width="2"/><line x1="${b}" y1="-28" x2="${b}" y2="-12" stroke="#f4efe6" stroke-width="2"/></g>`;
    w += lbl((a + b) / 2, -36, '8 cm', '#f4efe6', 9, 'middle', gOp);
  }
  // falling pumpkin: rolls off at 1 m/s, then free fall y = ½gt²
  if (u2 > 2.6) {
    const roll = prog(u2, 2.6, 3.2);
    let px = (X_STOP + 0.1 + roll * 0.42) * PPM, py = -124 + roll * 10;
    if (u2 > 3.2) { const q = Math.min(u2 - 3.2, 1.2); px = (X_STOP + 0.52 + q * 1.0) * PPM; py = -114 + 0.5 * G * q * q * PPM; }
    if (u2 < 4.6) w += `<g transform="translate(${px} ${py}) rotate(${(u2 - 2.6) * 300})"><ellipse rx="20" ry="16" fill="#F7892A" stroke="#1d0d00" stroke-width="3"/><rect x="-3" y="-24" width="6" height="10" fill="#6B8E23"/></g>`;
  }
  // the king: trips, gets up, lunges for the crate's rope, digs in and pulls back, then hauls it home
  const crateAtP = SIM_C.at(TAU_P).x;
  let kx, st = { t, eyes: 'round', phase: 0, walking: false };
  let em = null, holding = false;
  if (u < 0.35) { kx = -2.6; st.lean = -70 + u * 200; }
  else if (u < 1.1) { const p = easeInOut(prog(u, 0.35, 1.1)); kx = lerp(-2.6, crateAtP - PULL, p); st.walking = true; st.phase = u * 40; st.lean = 25; st.eyes = 'angry'; }
  else { kx = cx - PULL; holding = true; }
  if (u >= 1.1 && !stopped) { st.lean = -24; st.eyes = 'angry'; st.heat = 0.4; st.armL = [380, 560, [40, -40]]; st.armR = [430, 600, [40, -40]]; } // heels dug in, skidding
  if (u > 0.45 && u < 1.6) em = ['!', pulse(u, 0.45, 1.6)];
  if (stopped) {
    st.eyes = 'tired'; st.lean = -8; st.armL = [380, 560, [40, -40]]; st.armR = [430, 600, [40, -40]];
    if (u2 > 0.6 && u2 < 2.4) em = ['…', pulse(u2, 0.6, 2.4)];
    if (u2 > 2.6) { st.eyes = 'round'; st.eyeDY = -10; st.eyeDX = 16; }
    if (u2 > 4.6) { st.eyes = 'sad'; st.armR = [60, -60, [60, 60]]; st.eyeDY = 0; st.eyeDX = 0; } // facepalm
    if (u2 > 7.5) { st.eyes = 'happy'; st.armR = [430, 600, [40, -40]]; }
    if (u2 > 9.5) { st.armL = [380, 560, [40, -40]]; st.armR = [430, 600, [40, -40]]; st.lean = -14; st.eyeDX = -16; st.walking = home > 0.01; st.phase = home * TAU * 0.85; }
  }
  // the crate's rope: lies on the ground behind it, then runs from his hands
  const ropeEnd = [cx * PPM - 50, -45];
  if (holding) {
    // hand position: local (405, 580) relative to the feet pivot, rotated by the lean
    const lx = 405 * KSC, ly = (580 - 1022) * KSC, r = ((st.lean || 0) * Math.PI) / 180;
    w += rope(kx * PPM + lx * Math.cos(r) - ly * Math.sin(r), lx * Math.sin(r) + ly * Math.cos(r), ropeEnd[0], ropeEnd[1], 6);
  } else {
    w += `<path d="M ${ropeEnd[0]} ${ropeEnd[1]} q -40 40 -90 42 t -80 0" fill="none" stroke="#c9a27a" stroke-width="5"/>`;
  }
  w += kingW(kx * PPM, 0, st);
  if (em) w += emote(kx * PPM + 60, -300, em[0], em[1]);
  let s = sky(t, cam.x * PPM) + hills(cam.x, t) + sideCam(cam, w);
  if (slow) {
    const sp = Math.min(prog(u, slowStartU, slowStartU + 0.4), 1 - prog(u, slowEndU - 0.4, slowEndU));
    s += `<rect width="${W}" height="${H}" fill="url(#vign)" opacity="${sp}"/>` + lbl(W - 60, 80, 'สโลว์โมชัน ×0.25', '#f4efe6', 32, 'end', sp);
  }
  s += lbl(60, 70, 'เกือบไปแล้ว', '#cdbfe6', 30, 'start', clamp(pulse(t, T6 + 0.2, T6 + 4) * 3));
  s += capBar('ไม่มีราชา: แรงเสียดทานอย่างเดียว a = −2 m/s² → หยุดเลยขอบผา', '#ff8787', clamp(pulse(u, 0.4, 1.4) * 3));
  s += capBar('ราชาดึงรั้ง 20 N: ΣF = −60 N → a = −3 m/s² → หยุดก่อนถึงขอบ', '#8ce99a', clamp(pulse(u, 1.5, slowEndU) * 3));
  // fade out to the end card
  s += `<rect width="${W}" height="${H}" fill="#000" opacity="${prog(t, T_END_CARD - 1.2, T_END_CARD)}"/>`;
  return s;
}

// ================= END CARD =================
function endCard(t) {
  const u = t - T_END_CARD;
  let s = `<rect width="${W}" height="${H}" fill="#08070f"/>`;
  s += lbl(W / 2, 240, 'ราชากับกล่องฟักทอง', '#FFE45C', 64, 'middle', prog(u, 0.2, 1));
  s += lbl(W / 2, 310, 'เวกเตอร์ · แรง · สมดุล · การเคลื่อนที่', '#cdbfe6', 34, 'middle', prog(u, 0.6, 1.4));
  const lines = ['ระยะทาง = สเกลาร์ (ขนาด) · การกระจัด = เวกเตอร์ (ขนาด + ทิศทาง)', 'รวมแรงแบบหางต่อหัว ได้แรงลัพธ์ ΣF', 'ΣF = 0 → สมดุล: อยู่นิ่ง หรือ เคลื่อนที่ด้วยความเร็วคงที่', 'ΣF ≠ 0 → มีความเร่ง a = ΣF / m'];
  lines.forEach((l, i) => (s += lbl(W / 2, 470 + i * 86, l, '#f4efe6', 38, 'middle', prog(u, 1.6 + i * 1.1, 2.3 + i * 1.1))));
  if (CREDIT) s += lbl(W / 2, 960, CREDIT, '#9a8fb5', 30, 'middle', prog(u, 6, 7));
  return s + `<rect width="${W}" height="${H}" fill="#000" opacity="${prog(u, 10.8, 12)}"/>`;
}

// ================= MAIN =================
window.SCENE_INFO = { w: W, h: H, fps: FPS, dur: T_END };
window.STORY = { T5, T_CROSS, slowStartU, slowEndU, T_END_CARD, TAU_P, tBreak, tRest, tLetGo, T6, V6, TAU_STOP, X_STOP, EDGE, FRICTION_ONLY_STOP, T6_STOP, T_END };
const stage = document.getElementById('stage');
window.renderFrame = (t) => {
  window.FX = { k: [], m: [], e: [], cv: 0, strain: 0, slow: 0 };
  let s;
  if (t < T5) s = actSide(t);
  else if (t < T6) s = actTop(t);
  else if (t < T_END_CARD) s = actCliff(t);
  else s = endCard(t);
  // crossfades between views
  let fade = Math.max(1 - prog(t, 0, 1.2), pulse(t, T5 - 0.5, T5 + 0.5), pulse(t, T6 - 0.4, T6 + 0.4));
  stage.innerHTML = BASE_DEFS + s + (fade > 0.01 ? `<rect width="${W}" height="${H}" fill="#000" opacity="${fade.toFixed(3)}"/>` : '');
};
const q = new URLSearchParams(location.search);
window.renderFrame(q.has('t') ? +q.get('t') : 0);
