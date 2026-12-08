// "The Pumpkin King and the Crate" — a wordless physics short (vectors, forces, equilibrium, motion).
// The king discovers the physics by doing things; physics labels react to him. No narration, no text boxes.
// Deterministic: renderFrame(t). One pumpkin crate throughout: m = 20 kg, g = 10 m/s²,
// static friction max = 60 N (μs = 0.3), kinetic friction = 40 N (μk = 0.2).
// Every motion of the crate comes from simulate(): the numbers on screen are the numbers that move it.

const W = 1920, H = 1080, FPS = 30;
const CREDIT = ''; // e.g. 'Made by Firstname Lastname, Grade 10/1, No. 1' -> shown on the end card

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
// he starts just behind the flag spot, plants the flag, steps onto it and sets off
const kingWalkX = track([[0, -0.4], [3.3, -0.4], [4.1, 0, 'walk'], [4.6, 0], [10, 6, 'walk'], [16.5, 6], [18, 6], [25, -3, 'walk'], [32, -3], [36.8, 4, 'walk'], [60, 4], [66, 12 - 1.0, 'walk']]); // ends with his hands on the crate (REACH = 1.0)
const kingFace = (t) => ((t > 17.1 && t < 32.4) ? -1 : 1); // +1 faces right, -1 faces left (Act 1–2)
const DIST = []; // cumulative distance walked, sampled every 1/60 s up to 38 s
{ let d = 0, px = kingWalkX(0); for (let i = 0; i <= 38 * 60; i++) { const x = kingWalkX(i / 60); d += Math.abs(x - px); px = x; DIST.push(d); } }
const distAt = (t) => DIST[clamp(Math.round(t * 60), 0, DIST.length - 1)];
// the walk split into straight legs (one per direction): [startTime, startX]
const LEGS = [];
{ let dir = 0, px = kingWalkX(4.6);
  for (let i = 4.6 * 60 + 1; i <= 38 * 60; i++) { const t = i / 60, x = kingWalkX(t), d = Math.sign(Math.round((x - px) * 1e6));
    if (d !== 0 && d !== dir) { LEGS.push([t - 1 / 60, px]); dir = d; } px = x; } }
const T_CROSS = (() => { for (let t = 18; t < 25; t += 1 / 600) if (kingWalkX(t) < 0) return t; return 22; })(); // passes the flag going left

// ---- Act 3–4: pushing the crate (crate starts at x = 12 m; king's hands reach 1.12 m behind its centre) ----
const CRATE0 = 12, REACH = 1.0, PULL = 1.55; // hands-to-crate-centre when pushing; rope length when pulling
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
const T7 = T6_STOP + 22, T8 = T7 + DUR7;          // Act 7 (ice) and Act 8 (seesaw) come from acts78.js
const T_END_CARD = T8 + DUR8, T_END = T_END_CARD + 14;

// ================= DRAWING KIT =================
const PPM = 100;      // world px per metre (side and top views)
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

function capBar(text, color, op, y = 150) {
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
// dust puffs: a burst at progress p (0..1) around (x, y)
function dust(x, y, p, n = 8, spread = 70, col = '#e9e2d4') {
  if (p <= 0 || p >= 1) return '';
  let s = '';
  for (let i = 0; i < n; i++) {
    const a = Math.PI + (i / (n - 1)) * Math.PI, r = easeOutCubic(p) * spread * (0.6 + (i % 3) * 0.25);
    s += `<circle cx="${x + Math.cos(a) * r * 1.4}" cy="${y + Math.sin(a) * r * 0.45 - p * 10}" r="${(7 + p * 16) * (0.7 + (i % 2) * 0.4)}" fill="${col}" opacity="${((1 - p) * 0.75).toFixed(3)}"/>`;
  }
  return s;
}
// a continuous trail of puffs while something skids (active = 0..1)
function skid(x, y, t, active, dir = -1) {
  if (active <= 0.01) return '';
  let s = '';
  for (let k = 0; k < 6; k++) {
    const age = ((t * 12 + k / 6) % 1), r = 6 + age * 22;
    s += `<circle cx="${x + dir * age * 60 + Math.sin(k * 7) * 8}" cy="${y - age * 26 - (k % 2) * 6}" r="${r}" fill="#e9e2d4" opacity="${((1 - age) * 0.7 * active).toFixed(3)}"/>`;
  }
  return s;
}
// head position of a rig in world px (for emotes and gaze lines)
const headW = (kx, ky, p) => { const [hx, hy] = rigToWorld(kx, ky, p.face || 1, 14 + (p.hipDX || 0), RIG.headY + (p.hipDY || 0), p.lean || 0); return [hx, hy - (p.hop || 0)]; };

// the flag the king plants at the start
function flagW(x, bottomY, t, op = 1) {
  const wave = Math.sin(t * 5) * 8, w2 = Math.sin(t * 5 - 1) * 6;
  return `<g opacity="${op}"><line x1="${x}" y1="${bottomY}" x2="${x}" y2="${bottomY - 130}" stroke="#f4efe6" stroke-width="5" stroke-linecap="round"/>
    <path d="M ${x} ${bottomY - 130} Q ${x + 26} ${bottomY - 128 + wave} ${x + 52} ${bottomY - 118 + w2} L ${x} ${bottomY - 100} Z" fill="#e63946" stroke="#7a0f1a" stroke-width="2"/></g>`;
}

function actSide(t) {
  const c = crateA(t);
  FX.cv = c.v; FX.strain = c.v === 0 && t > 66 && t < 100 ? c.F / 60 : 0;
  const pushing = t >= 66 && t < 100.1;
  // ---- where the king is and how fast he goes ----
  const xr = crateA(100.1).x - REACH, vr = crateA(100.1).v, tauR = Math.min(t - 100.1, 0.7);
  const kxAt = (q) => (q < 66 ? kingWalkX(q) : q < 100.1 ? crateA(q).x - REACH : xr + vr * (Math.min(q - 100.1, 0.7) - Math.min(q - 100.1, 0.7) ** 2 / 1.4));
  const kx = kxAt(t), speed = Math.abs(kxAt(t + 1 / 60) - kxAt(t - 1 / 60)) * 30;
  const face = t < 40 ? kingFace(t) : 1;
  const dWalk = t < 38 ? distAt(t) : distAt(38) + Math.abs(kx - 4);
  const p = { t, face, d: t < 66 ? dWalk : kx + 30, speed, eyes: 'happy', lean: 0, cape: clamp(speed / 3.2) };
  let em = null, shake = 0;
  const K = kx * PPM;
  const L = (wx, wy) => toRig(K, 0, face, wx, wy); // world px -> rig local

  // ---- Act 1: plant the flag (1–3.2 s) ----
  let flagBottom = 0, flagHeld = false;
  if (t < 3.3) {
    const up = easeInOut(prog(t, 1.0, 2.1)), slam = easeInCubic(prog(t, 2.1, 2.4));
    flagBottom = t < 2.1 ? lerp(-30, -75, up) : lerp(-75, 0, slam);
    flagHeld = t < 2.9;
    const hand = L(0, flagBottom - 118);
    p.handN = hand; p.handF = L(-6, flagBottom - 70);
    p.squash = t < 2.1 ? 1 + up * 0.06 : 1 - 0.12 * pulse(t, 2.35, 2.8);
    p.lean = t < 2.1 ? -6 * up : 10 * pulse(t, 2.2, 2.9);
    p.eyes = t < 2.1 ? 'squint' : 'happy';
    if (t > 2.9) { p.handN = null; p.handF = null; }
    shake = 5 * pulse(t, 2.4, 2.6);
    if (t < 1) { p.eyeDX = Math.sin(t * 3) * 20; }
  }
  // ---- Act 1 acting ----
  if (t >= 10 && t < 16.5) { // looks down at the tape, crouches and taps it, scratches his head
    p.eyeDY = 18; p.eyes = 'round';
    em = ['!', pulse(t, 10.2, 11.4)];
    const cr = clamp(prog(t, 11.2, 11.9) - prog(t, 14.2, 14.9));
    p.hipDY = cr * 230; p.lean = cr * 30; p.feet = cr > 0.05 ? [[120, 0, 0], [-110, 0, 0]] : undefined;
    if (cr > 0.05) p.handN = [lerp(30, 260, cr) + Math.sin(t * 9) * 20 * cr, lerp(-420, -110, cr) + Math.max(0, Math.sin(t * 18)) * 30 * cr];
    if (t > 14.9) { p.handN = [70 + Math.sin(t * 14) * 20, -1110]; p.eyes = 'round'; p.eyesR = 'squint'; em = ['?', pulse(t, 15, 16.5)]; p.eyeDY = 0; p.headTilt = -8; }
  }
  if (t >= 16.5 && t < 17.8) { // spots the displacement arrow above, hops round to face back
    const a = pulse(t, 16.55, 16.9), h = pulse(t, 16.9, 17.4);
    p.squash = 1 - 0.12 * a + 0.1 * h; p.hop = h * 40; p.eyes = 'wow'; p.eyeDY = -16;
    em = ['!', pulse(t, 16.6, 17.6)];
  }
  if (t >= 18.5 && t < 25) {
    p.eyes = 'round'; p.eyeDY = -14; p.headTilt = -6; // watches the shrinking arrow while walking back
    if (t < T_CROSS) em = ['?', pulse(t, 19, 21.5)];
    else { em = ['!', pulse(t, T_CROSS, T_CROSS + 1.4)]; p.eyes = 'wow'; }
  }
  if (t >= 25 && t < 32) {
    p.eyeDY = 18; p.eyes = 'round'; p.eyeDX = -20; // looks back down at the tape
    if (t > 28.6) { p.eyeDX = -10; p.eyeDY = -14; }
    if (t > 30.2) { // shrug
      const sp = easeOutBack(prog(t, 30.2, 30.6)) * (1 - prog(t, 31.6, 32));
      p.handN = [lerp(40, 250, sp), lerp(-420, -840, sp)]; p.handF = [lerp(-20, -200, sp), lerp(-420, -830, sp)];
      p.headTilt = 10 * sp; p.eyes = 'tired'; p.hop = 8 * sp; em = ['?', pulse(t, 30.2, 32.2)];
    }
  }
  if (t >= 31.9 && t < 32.7) { const h = pulse(t, 32.0, 32.6); p.hop = h * 36; p.squash = 1 + 0.08 * h; }

  // ---- Act 2: grab the vector, turn it, stretch it, throw it ----
  const HPM = 22; // px per metre once the vector is small enough to hold
  let held = null; // { tail:[x,y], ang (deg, world), mag, len(px) }
  if (t >= 36.8 && t < 60) {
    p.eyes = 'round'; p.eyeDY = -16;
    if (t < 38.4) em = ['!', pulse(t, 37.2, 38.6)];
    // jump: crouch 38.4–39.3, airborne 39.3–40.1, land squash 40.1–40.6
    const cr = pulse(t, 38.4, 39.4), air = t > 39.3 && t < 40.1 ? Math.sin(Math.PI * (t - 39.3) / 0.8) : 0, land = pulse(t, 40.05, 40.6);
    p.squash = 1 - cr * 0.16 + air * 0.1 - land * 0.14;
    p.hipDY = cr * 90 + land * 70;
    p.hop = air * 150;
    if (t > 38.4 && t < 39.4) { p.handN = [-120, -380]; p.handF = [-170, -360]; p.lean = 12 * cr; }
    if (air > 0) { p.handN = [60, -1330]; p.handF = [10, -1300]; p.feet = [[40, -20, 20], [-50, 10, 30]]; p.eyes = 'wow'; p.cape = 0.5; p.capeLift = -260 * air; }
    if (t >= 39.85) {
      // the vector shrinks into his hand when he catches it
      const sh = easeOutCubic(prog(t, 39.85, 40.35));
      const ang = track([[42, 0], [44.2, 45], [46.2, 90], [48.2, 180], [50.2, 360], [51.0, 450]])(t);
      let mag = track([[51.8, 4], [53.8, 6, 'io']])(t);
      const lenP = mag * HPM;
      const handNow = [K + face * 34, -122 - p.hop]; // wand hand in front of the chest (world)
      let tail = [lerp(0, handNow[0], sh), lerp(-310, handNow[1], sh)];
      let len = lerp(400, lenP, sh);
      let a = ang;
      if (t >= 51 && t < 51.8) { // plants the tail on the ground in front of his foot, pointing up
        const q = easeInOut(prog(t, 51, 51.7));
        tail = [lerp(handNow[0], K + 58, q), lerp(handNow[1], 0, q)];
        p.hipDY = 160 * pulse(t, 51, 52.2); p.lean = 18 * pulse(t, 51, 52.2);
      }
      if (t >= 51.8 && t < 54.2) { tail = [K + 58, 0]; a = 90; }
      if (t >= 54.2) { // picks it up again, admires it, then javelin
        const q = easeInOut(prog(t, 54.2, 54.8));
        tail = [lerp(K + 58, handNow[0] - 30, q), lerp(0, -165, q)]; a = 90 - q * 20;
      }
      held = { tail, ang: a, mag, len, labelOp: prog(t, 40.6, 41.2) };
      // hands follow the vector
      const ur = (a * Math.PI) / 180;
      const tip = [tail[0] + Math.cos(ur) * len, tail[1] - Math.sin(ur) * len];
      if (t < 51) { p.handN = L(tail[0], tail[1] + p.hop); p.lean = 0; }
      if (t >= 51 && t < 51.8) p.handN = L(tail[0], tail[1]);
      if (t >= 51.8 && t < 54.2) { // foot on the tail, both hands pull the tip up
        p.feet = [[L(K + 58, 0)[0] - 30, -40, 0], [-120, 0, 0]];
        p.handN = L(tip[0], tip[1]); p.handF = L(tip[0] - 6, tip[1] + 14);
        const str = prog(t, 51.8, 53.8);
        p.hipDY = lerp(200, 20, str); p.lean = lerp(22, 4, str);
        p.eyes = t < 53.8 ? 'angry' : 'wow'; p.heat = t < 53.8 ? 0.4 * str : 0;
        p.hipDX = Math.sin(t * 50) * 6 * (t < 53.8 ? 1 : 0);
      }
      if (t >= 54.2 && t < 57) { p.handN = L(tail[0] + 20, tail[1] - len * 0.4); p.eyes = 'happy'; em = ['♪', pulse(t, 54.8, 56.4)]; }
      p.eyes = t > 54.2 ? 'happy' : t > 53.8 ? 'wow' : t > 51.8 ? p.eyes : 'round';
      if (t < 51) p.eyeDY = -6;
    }
    if (t >= 56.6 && t < 60) { // javelin: wind up 56.6–57.5, throw 57.5–57.9, follow through
      const w = easeInOut(prog(t, 56.6, 57.5)), th = easeOutCubic(prog(t, 57.5, 57.85));
      p.lean = -14 * w + 30 * th - 16 * prog(t, 58.2, 59);
      p.handN = [lerp(lerp(90, -260, w), 320, th), lerp(lerp(-1000, -1080, w), -760, th)];
      p.handF = [lerp(140, 300, w * (1 - th)), lerp(-720, -800, w)];
      p.feet = [[lerp(80, 220, th), 0, 0], [lerp(-80, -200, w), 0, 0]];
      p.eyes = th > 0 ? 'wow' : 'angry'; p.eyeDX = 20; p.eyeDY = -10;
      const tailW = [K + p.handN[0] * RIG.S, p.handN[1] * RIG.S];
      if (held) { held.tail = t < 57.8 ? [tailW[0] - held.len * 0.5, tailW[1]] : [K + 53 - held.len * 0.5, -125]; held.ang = 0; }
      if (t > 58.6) { p.eyes = 'happy'; p.eyeDY = -12; }
    }
  }
  // ---- Act 3–4: pushing ----
  if (t >= 60 && t < 66) { p.eyes = 'happy'; if (t < 61.5) em = ['!', pulse(t, 60, 61.5)]; }
  if (pushing) {
    const on = easeOutCubic(prog(t, 66, 66.5));
    const strain = clamp((c.F - 20) / 40);
    const static_ = c.v === 0;
    const hN = L(c.x * PPM - 48, -78), hF = L(c.x * PPM - 50, -62);
    p.handN = [lerp(60, hN[0], on), lerp(-420, hN[1], on)]; p.handF = [lerp(-20, hF[0], on), lerp(-420, hF[1], on)];
    p.lean = lerp(0, 20 + strain * 8 + (c.v > 0 ? 4 : 0), on);
    p.eyes = strain > 0.6 && static_ ? 'angry' : static_ ? 'squint' : 'happy';
    p.heat = static_ ? strain * 0.55 : 0;
    if (static_) { // feet braced, body trembling, sinking a little as he strains
      p.feet = [[70, 0, 0], [lerp(-150, -330, strain), 0, lerp(0, 22, strain)]];
      p.hipDY = 40 + strain * 70; p.hipDX = Math.sin(t * 47) * strain * 7; p.squash = 1 - strain * 0.05;
      p.speed = 0;
    }
    if (t > tBreak && t < tBreak + 0.8) { const k = pulse(t, tBreak, tBreak + 0.8); p.lean += 14 * k; p.eyes = 'wow'; em = ['!', pulse(t, tBreak, tBreak + 1.2)]; }
    if (t > 88.4 && t < 91) { p.eyes = 'angry'; p.lean += 8; p.heat = 0.3; }
    if (t > 91 && t < 95) { p.eyes = 'wow'; em = ['!', pulse(t, 91.3, 93)]; }
    if (t > 96.5) { p.eyes = 'tired'; }
    shake = Math.max(shake, 4 * pulse(t, tBreak - 0.05, tBreak + 0.25));
  }
  if (t >= 100.1) { // lets go, runs out of steps, hands on knees, then sits down and whistles
    const sit = easeInOut(prog(t, 101.8, 102.6));
    p.eyes = 'tired';
    const knees = easeOutCubic(prog(t, 100.6, 101.1)) * (1 - sit);
    p.lean = 30 * knees - 8 * sit; p.hipDY = 60 * knees + 250 * sit;
    p.handN = [lerp(lerp(40, 150, knees), 160, sit), lerp(lerp(-420, -330, knees), -190, sit)];
    p.handF = [lerp(lerp(-20, 100, knees), -150, sit), lerp(lerp(-420, -330, knees), -150, sit)];
    if (sit > 0) p.feet = [[lerp(60, 300, sit), 0, -10 * sit], [lerp(-60, 240, sit), 0, -10 * sit]];
    if (t > 102.6) em = ['…', pulse(t, 102.6, 104)];
    if (t > 104) { em = ['♪', pulse(t, 104, 106)]; p.eyes = 'happy'; p.mouthShape = ['.#.', '#.#', '.#.']; p.headTilt = Math.sin(t * 4) * 6; }
  }

  // ---- camera ----
  const camX = track([[0, -0.2], [3.4, -0.2], [4.6, 0.8], [10.5, 5.2], [14.5, 5.8], [16.5, 4.4], [19, 3.4], [25, 0.2], [27, 1.4], [32, 1.4], [36.8, 3.4], [40, 3.0], [50, 3.2], [56, 3.6], [57.6, 4.6], [60, 6.5], [64, 10.2], [67, 11.6]])(t);
  const camZ = track([[0, 1.9], [3.4, 1.9], [4.6, 1.9], [10.4, 1.8], [11.8, 2.3], [14.4, 2.3], [16.5, 1.4], [25, 1.3], [27, 1.15], [32, 1.15], [36.8, 1.45], [39.2, 1.45], [40.6, 2.0], [56, 2.0], [57.6, 1.25], [60, 1.0], [62.5, 0.72], [65.5, 0.72], [67.5, 1.35], [80, 1.35], [82, 1.25]])(t);
  const follow = prog(t, 66, 68);
  const cam = { x: lerp(camX, c.x + 0.9, follow), z: camZ, y: track([[0, 120], [3.4, 120], [4.6, 40], [11.4, 40], [11.8, -60], [14.4, -60], [16, 40], [25, 40], [27, 0], [36.8, 0], [39.2, 60], [40.6, 150], [56, 150], [57.6, 0]])(t) };
  if (t >= 100.1) { cam.x = lerp(c.x + 0.9, kx + 0.6, prog(t, 100.8, 103)); cam.z = lerp(1.25, 1.9, prog(t, 101, 103.5)); cam.y = lerp(0, 150, prog(t, 101, 103.5)); }
  cam.x += (Math.sin(t * 91) * shake) / PPM; cam.y += Math.cos(t * 83) * shake;

  // ---- world ----
  let w = sideGround(-30, 130);
  for (let m = -14; m <= 130; m += 7) w += lantern(m + 0.5);
  if (!flagHeld) w += flagW(0, flagBottom, t, 1 - prog(t, 58, 60));
  w += dust(0, 0, prog(t, 2.4, 3.2), 9, 80);
  w += lbl(-14, -96, 'START', '#f4efe6', 22, 'end', prog(t, 2.7, 3.4) * (1 - prog(t, 58, 60)));

  // distance: every leg of the walk is laid out under the ground, one row per leg, so going back adds a new row
  const rOp = prog(t, 4.6, 5.4) * (1 - prog(t, 58, 60));
  if (rOp > 0 && t < 60) {
    const tt = Math.min(t, 38);
    const legs = LEGS.filter((l) => l[0] <= tt).map((l, i, arr) => [l[1], i + 1 < arr.length ? arr[i + 1][1] : kingWalkX(tt)]);
    if (!legs.length) legs.push([0, 0]);
    const ink = '#1a1426';
    let r = `<g opacity="${rOp.toFixed(3)}">`, lo = 0, hi = 0;
    legs.forEach(([x0, x1], i) => {
      const y = 24 + i * 22, a = x0 * PPM, b = x1 * PPM, dir = Math.sign(x1 - x0) || 1;
      lo = Math.min(lo, a, b); hi = Math.max(hi, a, b);
      r += `<line x1="${a}" y1="${y - 8}" x2="${a}" y2="${y + 8}" stroke="${ink}" stroke-width="3"/>`;
      if (Math.abs(b - a) > 30) r += vec(a, y, b, y, ink, 1, 4);
      for (let m = 1; m < Math.abs(x1 - x0); m++) r += `<line x1="${a + dir * m * PPM}" y1="${y - 6}" x2="${a + dir * m * PPM}" y2="${y + 6}" stroke="${ink}" stroke-width="2.5"/>`;
    });
    r += '</g>';
    const parts = legs.map(([x0, x1]) => Math.abs(x1 - x0));
    const d = parts.reduce((q, z) => q + z, 0);
    const bigR = t > 26 && t < 33 ? 1.5 : 1;
    const txt = parts.length > 1 ? `distance  ${parts.map((q) => (Math.abs(q - Math.round(q)) < 0.05 ? q.toFixed(0) : q.toFixed(1))).join(' + ')} = ${fmt(d)} m` : `distance  ${fmt(d)} m`;
    const ly = 24 + legs.length * 22 + 30 * bigR;
    const lx = clamp((lo + hi) / 2, K - 260, K + 260);
    w += r + lbl(lx, ly, txt, ink, 22 * bigR, 'middle', rOp).replace('stroke:#0b0816', 'stroke:#cfc8bb');
    w += lbl(lx, ly + 32 * bigR, 'scalar: size only, every step adds up', '#5a4f6e', 19 * bigR, 'middle', rOp * prog(t, 30.2, 31)).replace('stroke:#0b0816', 'stroke:#cfc8bb');
  }
  // displacement arrow above (Act 1): from the flag straight to where he is now
  const dOp = prog(t, 16.6, 17.2);
  if (dOp > 0 && t < 39.85) {
    const disp = kingWalkX(t), x = disp * PPM, y = -310;
    const col = disp < -0.05 ? '#ff9ec7' : '#7fe3d6';
    const pop = 1 + 0.25 * pulse(t, 16.6, 17.2) + 0.3 * pulse(t, T_CROSS - 0.05, T_CROSS + 0.4);
    if (Math.abs(x) > 3) w += vec(0, y, x, y, col, dOp, 7 * pop);
    else w += `<circle cx="0" cy="${y}" r="${9 * pop}" fill="${col}" opacity="${dOp}"/>`;
    w += `<line x1="0" y1="${y - 18}" x2="0" y2="${y + 18}" stroke="${col}" stroke-width="4" opacity="${dOp}"/>`;
    w += `<line x1="0" y1="${y + 18}" x2="0" y2="-130" stroke="${col}" stroke-width="2" stroke-dasharray="4 8" opacity="${dOp * 0.6}"/>`;
    const big = t > 26 && t < 33 ? 1.5 : 1;
    const sign = disp >= 0.05 ? '+' : disp <= -0.05 ? '−' : '';
    w += lbl(x / 2, y - 26, `displacement  ${sign}${fmt(Math.abs(disp))} m`, col, 24 * big * pop, 'middle', dOp);
    w += lbl(x / 2, y - 26 - 34 * big, 'vector: size + direction', '#a8efe6', 19 * big, 'middle', dOp * prog(t, 30.6, 31.4));
  }
  if (held) {
    const ur = (held.ang * Math.PI) / 180;
    const tip = [held.tail[0] + Math.cos(ur) * held.len, held.tail[1] - Math.sin(ur) * held.len];
    let a = vec(held.tail[0], held.tail[1], tip[0], tip[1], '#7fe3d6', 1, lerp(7, 5, prog(t, 39.85, 40.35)));
    let fly = '';
    if (t >= 57.8) { // thrown: flies up-right, spins, bursts
      const q = prog(t, 57.8, 59.2);
      const cx = (held.tail[0] + tip[0]) / 2, cy = (held.tail[1] + tip[1]) / 2;
      const fx = cx + q * 520, fy = cy - q * 300 + q * q * 140;
      a = q < 1 ? `<g transform="translate(${fx - cx} ${fy - cy}) rotate(${-q * 40} ${cx} ${cy})">${a}</g>` + `<path d="M ${fx - 80} ${fy + 10} l -60 8 M ${fx - 70} ${fy - 8} l -70 4" stroke="#a8efe6" stroke-width="3" opacity="${1 - q}"/>` : '';
      fly = sparkles(cx + 520, cy - 160, prog(t, 59.2, 60), 14, '#7fe3d6');
    }
    w += fly;
    if (t < 57.8) {
      const thr = ((held.ang % 360) + 360) % 360;
      const lx = (held.tail[0] + tip[0]) / 2 + (thr > 45 && thr < 135 ? 52 : 0), ly = Math.min(held.tail[1], tip[1]) - 38;
      w += lbl(lx, ly - 26, `size ${fmt(held.mag)} m`, '#7fe3d6', 19, 'middle', held.labelOp * (1 - prog(t, 56.4, 56.8)));
      w += lbl(lx, ly, `direction ${Math.round(thr)}°`, '#a8efe6', 17, 'middle', held.labelOp * (1 - prog(t, 56.4, 56.8)));
    }
    held.svg = a;
  }
  // the crate
  const wob = t > tBreak && t < tBreak + 0.6 ? Math.sin((t - tBreak) * 30) * 3 * (1 - prog(t, tBreak, tBreak + 0.6)) : 0;
  w += crateW(c.x * PPM, 0, 100, wob);
  if (t > tBreak && t < tBreak + 0.7) w += dust(c.x * PPM - 40, 0, prog(t, tBreak, tBreak + 0.7), 7, 60);
  if (c.v > 0.3) w += skid(c.x * PPM - 50, 0, t, clamp(c.v / 3) * 0.6);
  // vertical forces while the camera is wide (Act 3 opening)
  const vOp = pulse(t, 62.2, 67.6) > 0 ? clamp(pulse(t, 62.2, 67.6) * 2.2) : 0;
  if (vOp > 0) {
    const cx = c.x * PPM;
    w += vec(cx + 14, -50, cx + 14, -50 + 200 * FN, '#c77dff', vOp, 7) + lbl(cx + 40, 300, 'weight W = mg = 200 N', '#c77dff', 44, 'start', vOp);
    w += vec(cx - 14, -50, cx - 14, -50 - 200 * FN, '#74c0fc', vOp, 7) + lbl(cx - 40, -400, 'normal force N = 200 N', '#74c0fc', 44, 'end', vOp);
    w += lbl(cx, -520, 'vertical: N = W  →  ΣF = 0', '#f4efe6', 48, 'middle', vOp * prog(t, 64, 64.8));
  }
  // horizontal forces on the crate
  if (t >= 66.5 && t < 103) {
    const cx = c.x * PPM, op = prog(t, 66.5, 67.2) * (1 - prog(t, 102, 103));
    if (c.F > 0.5) w += vec(cx, -55, cx + c.F * FN, -55, '#ff9f43', op) + lbl(cx + c.F * FN + 12, -66, `push ${Math.round(c.F)} N`, '#ff9f43', 22, 'start', op);
    const fl = Math.abs(c.f);
    if (fl > 0.5) {
      const name = c.v === 0 ? (fl >= 59.5 ? 'MAX static friction' : 'static friction') : 'kinetic friction';
      w += vec(cx, -10, cx - fl * FN, -10, '#ff6b6b', op) + lbl(cx - fl * FN * 0.5, 40, `${name} ${Math.round(fl)} N`, '#ff6b6b', 22, 'middle', op).replace('stroke:#0b0816', 'stroke:#cfc8bb').replace('fill="#ff6b6b"', 'fill="#c92a2a"');
    }
    const net = c.net;
    const netTxt = Math.abs(net) < 0.5 ? 'ΣF = 0' : `ΣF = ${net > 0 ? '+' : '−'}${Math.round(Math.abs(net))} N`;
    w += lbl(cx, -232, netTxt, Math.abs(net) < 0.5 ? '#8ce99a' : '#ffd43b', 28, 'middle', op);
    if (Math.abs(net) >= 0.5) w += vec(cx, -205, cx + net * FN * 1.2, -205, '#ffd43b', op, 6);
    if (c.v > 0.01 || t > tBreak) w += vec(cx, -290, cx + c.v * 110, -290, '#4dd4ff', op, 6) + lbl(cx, -316, `v = ${fmt(c.v)} m/s`, '#4dd4ff', 24, 'middle', op);
  }
  // the king (and the vector he holds, drawn between his arms)
  w += kingR(K, 0, p);
  if (held && held.svg) w += held.svg;
  if (flagHeld) w += flagW(0, flagBottom, t);
  const [hx, hy] = headW(K, 0, p);
  if (em) w += emote(hx + 70 * face, hy - 70, em[0], em[1]);
  if (p.heat > 0.3) w += sparkles(hx + 40 * face, hy - 20, (t * 1.5) % 1, 5, '#74c0fc');
  if (pushing && c.v === 0) w += skid(K - 40, 0, t, clamp((c.F - 30) / 30) * 0.5);

  // ---- compose ----
  let s = sky(t, cam.x * PPM) + hills(cam.x, t) + sideCam(cam, w);
  const cards = [[0.5, 'DISTANCE vs DISPLACEMENT'], [38.2, 'VECTORS'], [60.2, 'FORCE & EQUILIBRIUM'], [82.2, 'NET FORCE & MOTION']];
  for (const [at, txt] of cards) s += lbl(60, 70, txt, '#cdbfe6', 30, 'start', clamp(pulse(t, at, at + 4.5) * 3));
  s += capBar('Displacement: straight from START to the king. Right = +', '#a8efe6', clamp(pulse(t, 17.2, 19.2) * 3));
  s += capBar('Walking back: distance grows, displacement shrinks', '#f4efe6', clamp(pulse(t, 19.4, T_CROSS - 0.1) * 3));
  s += capBar('Past the flag → displacement turns negative', '#ff9ec7', clamp(pulse(t, T_CROSS + 0.1, 26.5) * 3));
  s += capBar('Same arrow, new direction', '#a8efe6', clamp(pulse(t, 42.5, 49.8) * 3));
  s += capBar('Same direction, new size', '#a8efe6', clamp(pulse(t, 52, 54.2) * 3));
  s += capBar('Vector = magnitude + direction', '#a8efe6', clamp(pulse(t, 54.4, 56.4) * 3));
  s += capBar('Push harder, friction pushes back harder: still no motion', '#f4efe6', clamp(pulse(t, 70.5, 77) * 3));
  s += capBar('Push = friction → ΣF = 0 → constant velocity', '#8ce99a', clamp(pulse(t, 83.5, 88.2) * 3));
  s += capBar('ΣF ≠ 0 → it speeds up', '#ffd43b', clamp(pulse(t, 88.6, 91) * 3));
  s += capBar('Back to ΣF = 0 → it keeps the new speed (Newton\'s 1st law)', '#8ce99a', clamp(pulse(t, 91.4, 97.5) * 3));
  s += capBar('Let go: only friction left → ΣF ≠ 0 → slows to a stop', '#ff8787', clamp(pulse(t, 100, 103) * 3));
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
    w += vec(ox, oy, ox, oy - 40 * K, '#ffd166', opF) + lbl(ox, oy - 40 * K - 22, '40 N', '#ffd166', 30, 'middle', opF * prog(t, 121.5, 122));
  }
  const rOp = prog(t, 122.2, 123) * opF;
  if (rOp > 0) {
    w += vec(cp[0], cp[1], cp[0] + 30 * K, cp[1] - 40 * K, '#69db7c', rOp, 8);
    w += lbl(cp[0] + 15 * K - 70, cp[1] - 20 * K - 20, 'resultant 50 N', '#69db7c', 32, 'end', rOp * (1 - prog(t, 127.6, 128.3)));
    w += `<path d="M ${cp[0] + 70} ${cp[1]} A 70 70 0 0 0 ${cp[0] + 70 * 0.6} ${cp[1] - 70 * 0.8}" fill="none" stroke="#69db7c" stroke-width="4" opacity="${rOp}"/>` + lbl(cp[0] + 100, cp[1] - 30, '53°', '#69db7c', 26, 'start', rOp);
  }
  // friction (opposes the applied total while static)
  const frL = Math.hypot(fr[0], fr[1]);
  if (frL > 0.5) w += vec(cp[0], cp[1], cp[0] + fr[0] * K, cp[1] - fr[1] * K, '#ff6b6b', opF) +
    lbl(cp[0] + fr[0] * K - 20, cp[1] - fr[1] * K + 50, `friction ${Math.round(frL)} N`, '#ff6b6b', 28, 'end', opF);
  if (kp > 0.5) { // drawn ending at the king's hands, along the resultant
    const hx = cp[0] - 34, hy = cp[1] - 46;
    w += vec(hx - kp * U[0] * K, hy + kp * U[1] * K, hx, hy, '#ff9f43', opF) + lbl(cp[0] - 120, cp[1] + 84, `king pushes ${Math.round(kp)} N`, '#ff9f43', 28, 'middle', opF);
  }
  if (c.v > 0.01) w += vec(cp[0] + 80, cp[1] - 140, cp[0] + 80 + c.v * U[0] * 60, cp[1] - 140 - c.v * U[1] * 60, '#4dd4ff', 1, 6) + lbl(cp[0] + 140, cp[1] - 170, `v = ${fmt(c.v)} m/s`, '#4dd4ff', 28, 'start');
  // the helpers (drawn as seen from above: just their bodies)
  const strain = pullA || pullB ? Math.sin(t * 30) * 3 : 0;
  w += minion(A[0], A[1] + 40, 0.9, { walking: aIn < 1, phase: t * 12, lean: letGo ? 70 * trip : pullA ? 18 + strain : 0, eyes: letGo ? 'x' : pullA ? '>' : 'o' });
  w += minion(B[0], B[1], 0.9, { walking: bIn < 1, phase: t * 12, lean: letGo ? -70 * trip : 0, eyes: letGo ? 'x' : pullB ? '>' : 'o' });
  // the king walks in, carries the 40 N vector, then pushes along the resultant
  const kStart = [cp[0] - 700, cp[1] + 380];
  // the top view is drawn like a 3/4 overhead game: a character is in front of whatever sits north of his feet
  const kAtArrow = [cp[0] - 20, cp[1] + 80];
  const kCarry = [cp[0] + 30 * K + 44, cp[1] + 80];
  const kPush = [cp[0] - 120, cp[1] + 40];
  const kpT = track([[115, kStart], [118, kAtArrow, 'walk'], [121.5, kCarry, 'walk'], [126, kCarry], [129, kPush, 'walk']]);
  const kp5 = kpT(t);
  let dd = 0;
  { let pr = kpT(113); for (let q = 113; q <= Math.min(t, 129); q += 1 / 30) { const c2 = kpT(q); dd += Math.hypot(c2[0] - pr[0], c2[1] - pr[1]); pr = c2; } }
  const nx = kpT(t + 1 / 60), pv = kpT(t - 1 / 60), spd = (Math.hypot(nx[0] - pv[0], nx[1] - pv[1]) * 30) / PPM;
  const kf = t > 126.2 && t < 128.8 ? -1 : 1;
  const ks = { t, face: kf, d: dd / PPM, speed: t < 129 ? spd : 0, eyes: 'happy' };
  let em = null;
  if (t > 115.5 && t < 118) { ks.eyes = 'round'; em = ['?', pulse(t, 116, 118.4)]; }
  if (t > 118 && t < 118.6) { const k = pulse(t, 118, 118.6); ks.hipDY = 120 * k; ks.handN = [150, lerp(-420, -150, k)]; ks.handF = [100, lerp(-420, -150, k)]; } // bends to pick it up
  if (t > 118.6 && t < 121.5) { ks.handN = [-120, -1240]; ks.handF = [-200, -1220]; ks.eyeDY = -14; ks.eyeDX = -20; ks.lean = -4; }
  if (t > 121.5 && t < 122.2) { const k = pulse(t, 121.5, 122.2); ks.hop = 30 * k; ks.squash = 1 - 0.1 * k; }
  if (t > 123 && t < 126) { ks.eyes = 'round'; em = ['!', pulse(t, 125, 126.5)]; }
  if (t > 126 && t < 126.6) { const k = pulse(t, 126, 126.6); ks.hop = 24 * k; }
  if (t > 128.8 && t < 129.3) { const k = pulse(t, 128.8, 129.3); ks.hop = 24 * k; }
  if (t > 129 && !letGo) {
    const on = easeOutCubic(prog(t, 129.2, 129.7));
    ks.handN = [lerp(40, 520, on), lerp(-420, -540, on)]; ks.handF = [lerp(-20, 480, on), lerp(-420, -500, on)];
    ks.lean = 28 * on; ks.eyes = c.v > 0 ? 'happy' : 'angry'; ks.heat = c.v > 0 ? 0 : 0.4 * on;
    ks.d = dd / PPM + c.x; ks.speed = c.v;
    if (c.v === 0) { ks.feet = [[90, 0, 0], [-260, 0, 18]]; ks.hipDY = 50; ks.hipDX = Math.sin(t * 47) * 5 * on; }
  }
  let kx = kp5[0], ky = kp5[1];
  if (t > 129) { kx = kPush[0]; ky = kPush[1]; } // rides along behind the crate
  if (letGo) { // stays where he lost his grip and falls flat on his face
    const xl = crateT(tLetGo).x;
    kx = xl * U[0] * PPM - 120; ky = -xl * U[1] * PPM + 40;
    ks.rot = 84 * easeInCubic(trip); ks.eyes = 'wow'; ks.speed = 0; ks.feet = [[60, 0, 0], [-90, 0, 0]];
    ks.handN = [320, -700]; ks.handF = [280, -900];
  }
  if (t >= 113) {
    w += kingR(kx, ky, ks);
    const [hx, hy] = headW(kx, ky, ks);
    if (em) w += emote(hx + 70, hy - 70, em[0], em[1]);
    if (letGo) w += dust(kx + 120, ky, prog(t, tLetGo + 0.35, tLetGo + 1.0), 7, 60);
  }
  s += `<g transform="translate(${W / 2} ${H / 2}) scale(${cam.z}) translate(${-cam.x} ${-cam.y})">${w}</g>`;
  s += compassMini(1780, 130);
  s += lbl(60, 70, 'TOP VIEW · ADDING FORCE VECTORS', '#cdbfe6', 30, 'start', clamp(pulse(t, 106.5, 111) * 3));
  s += capBar('Tip-to-tail: resultant = √(30² + 40²) = 50 N', '#69db7c', clamp(pulse(t, 122.5, 126.5) * 3));
  s += capBar('But 50 N < 60 N (max static friction) → it won\'t budge', '#f4efe6', clamp(pulse(t, 126.5, 129.5) * 3));
  s += capBar('80 N > 60 N → it moves! ΣF = 80 − 40 = 40 N → a = ΣF/m = 2 m/s²', '#ffd43b', clamp(pulse(t, 130, tLetGo + 0.3) * 3));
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
    w += lbl(pred * PPM, -152, over ? 'stops here: OFF THE EDGE!' : 'new stopping point', col, 28);
    w += lbl(pred * PPM, -186, `s = v²/2a = ${fmt(pred - c.x, 2)} m`, col, 24);
  }
  // crate + forces
  const fallP = prog(u2, 3.2, 4.6); // one pumpkin rolls off the top and falls
  w += crateW(cx * PPM, 0, 100);
  if (!stopped || u2 < 9) {
    const op = 1 - prog(u2, 1, 1.5);
    const k = cx * PPM;
    w += vec(k, -8, k - FK * FN, -8, '#ff6b6b', op * (c.v > 0.01 ? 1 : 0)) + lbl(k - FK * FN - 10, 50, 'friction 40 N', '#c92a2a', 26, 'end', op * (c.v > 0.01 ? 1 : 0)).replace('stroke:#0b0816', 'stroke:#cfc8bb');
    if (Math.abs(c.F) > 0.5) w += vec(k, -55, k + c.F * FN, -55, '#ff9f43', op) + lbl(k - 60, 90, `king pulls ${Math.round(Math.abs(c.F))} N`, '#c25e00', 26, 'end', op).replace('stroke:#0b0816', 'stroke:#cfc8bb');
    if (c.v > 0.01) {
      w += vec(k, -330, k + c.v * 120, -330, '#4dd4ff', op, 6) + lbl(k, -360, `v = ${fmt(c.v)} m/s`, '#4dd4ff', 28, 'middle', op);
      w += lbl(k, -276, `ΣF = −${Math.round(FK + Math.abs(c.F))} N   a = −${fmt((FK + Math.abs(c.F)) / M)} m/s²`, '#ffd43b', 28, 'middle', op);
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
  // the king: scrambles up, dives for the crate's rope, digs in and pulls back (all in physics time τ, so slow motion slows him too)
  const crateAtP = SIM_C.at(TAU_P).x, kGrab = crateAtP - PULL;
  const kxTau = (q) => (q < 0.14 ? -0.9 : q < 0.46 ? lerp(-0.9, kGrab, easeInCubic(prog(q, 0.14, 0.46)) * 0.6 + prog(q, 0.14, 0.46) * 0.4) : q < TAU_P ? kGrab : SIM_C.at(Math.min(q, 4)).x - PULL);
  const p = { t: T6 + tau, face: 1, eyes: 'round', speed: 0, d: 0 };
  let kx, em = null, holding = false;
  if (!stopped) {
    kx = kxTau(tau);
    const sp = Math.abs(kxTau(tau + 0.01) - kxTau(tau - 0.01)) / 0.02;
    if (tau < 0.14) { const g = easeOutCubic(prog(tau, 0, 0.14)); p.rot = 84 * (1 - g); p.handN = [lerp(320, 120, g), lerp(-700, -500, g)]; p.handF = [lerp(280, 60, g), lerp(-900, -480, g)]; p.eyes = 'wow'; }
    else if (tau < 0.46) { // sprint, then a flat-out dive at the rope end
      p.d = kx; p.speed = sp; p.eyes = 'angry'; p.cape = 1;
      const dv = prog(tau, 0.38, 0.46);
      if (dv > 0) { p.lean = 15 + 40 * dv; p.handN = [lerp(200, 420, dv), lerp(-700, -260, dv)]; p.handF = [lerp(120, 380, dv), lerp(-700, -240, dv)]; p.hipDY = 120 * dv; p.feet = [[120, 0, 0], [-300 * dv - 60, -40 * dv, 30]]; }
    } else { // heels dug in, being dragged, pulling back
      holding = true;
      const k = easeOutCubic(prog(tau, 0.46, TAU_P + 0.06));
      p.lean = lerp(40, -26, k); p.hipDY = lerp(120, 70, k); p.eyes = 'angry'; p.heat = 0.45 * k;
      p.handN = [lerp(420, 300, k), lerp(-260, -560, k)]; p.handF = [lerp(380, 250, k), lerp(-240, -600, k)];
      p.feet = [[lerp(120, 300, k), 0, -22 * k], [lerp(-120, 90, k), 0, -10 * k]];
      p.hipDX = Math.sin(tau * 300) * 5 * k;
    }
    if (u > 0.45 && u < 1.8) em = ['!', pulse(u, 0.45, 1.8)];
  } else {
    kx = cx - PULL; holding = true;
    // the tension goes out of the rope: he plops down on his backside
    const sit = easeOutCubic(prog(u2, 0.3, 0.7)) * (1 - easeInOut(prog(u2, 7.5, 8.3)));
    p.eyes = 'tired'; p.lean = lerp(-20, -8, prog(u2, 0, 0.4));
    p.hipDY = lerp(70, 300, sit); p.feet = [[lerp(300, 330, sit), 0, -18 * sit], [lerp(90, 260, sit), 0, -10 * sit]];
    p.handN = [300 - 40 * sit, lerp(-560, -330, sit)]; p.handF = [250 - 40 * sit, lerp(-600, -300, sit)];
    if (u2 > 0.6 && u2 < 2.4) em = ['…', pulse(u2, 0.6, 2.4)];
    if (u2 > 2.6) { p.eyes = 'round'; p.eyeDY = -10; p.eyeDX = 16; }
    if (u2 > 3.4) { p.eyeDY = 16; }
    if (u2 > 4.6) { p.eyes = 'sad'; p.handF = [140, -990]; p.headTilt = 8; p.eyeDY = 0; p.eyeDX = 0; } // facepalm
    if (u2 > 7.5) { p.eyes = 'happy'; p.headTilt = 0; }
    if (u2 > 9.4) { // turns for home, rope over the shoulder, walks it back
      p.face = u2 > 9.8 ? -1 : 1; p.hop = 26 * pulse(u2, 9.5, 10.1);
      kx = cx - PULL * (p.face < 0 ? 1.0 : 1);
      p.handN = [-30, -800]; p.handF = [-80, -790]; p.lean = 14; p.d = home; p.speed = home > 0.01 ? 1 : 0; p.feet = undefined; p.hipDY = 0;
    }
  }
  // the crate's rope: lies on the ground behind it, then runs from his hands
  const K = kx * PPM;
  const ropeEnd = [cx * PPM - 50, -45];
  if (holding) {
    const hN = p.handN || [0, -420];
    const hx = K + hN[0] * RIG.S * p.face, hy = hN[1] * RIG.S - (p.hop || 0);
    w += rope(hx, hy, ropeEnd[0], ropeEnd[1], p.face < 0 ? 4 : 6);
  } else {
    w += `<path d="M ${ropeEnd[0]} ${ropeEnd[1]} q -40 40 -70 45 L ${ropeEnd[0] - PULL * PPM} 0" fill="none" stroke="#c9a27a" stroke-width="5"/>`;
  }
  w += kingR(K, 0, p);
  if (holding && !stopped) w += skid(K + 40, 0, T6 + tau, clamp(c.v / 2), 1);
  if (stopped) w += dust(K - 10, 0, prog(u2, 0.6, 1.3), 6, 50);
  const [hx6, hy6] = headW(K, 0, p);
  if (em) w += emote(hx6 + 70 * p.face, hy6 - 70, em[0], em[1]);
  let s = sky(t, cam.x * PPM) + hills(cam.x, t) + sideCam(cam, w);
  if (slow) {
    const sp = Math.min(prog(u, slowStartU, slowStartU + 0.4), 1 - prog(u, slowEndU - 0.4, slowEndU));
    s += `<rect width="${W}" height="${H}" fill="url(#vign)" opacity="${sp}"/>` + lbl(W - 60, 80, 'SLOW MOTION ×0.25', '#f4efe6', 32, 'end', sp);
  }
  s += lbl(60, 70, 'CLOSE CALL', '#cdbfe6', 30, 'start', clamp(pulse(t, T6 + 0.2, T6 + 4) * 3));
  s += capBar('Friction alone: a = −2 m/s² → stops past the edge', '#ff8787', clamp(pulse(u, 0.4, 1.4) * 3));
  s += capBar('King pulls 20 N: ΣF = −60 N → a = −3 m/s² → stops before the edge', '#8ce99a', clamp(pulse(u, 1.5, slowEndU) * 3));
  // fade out to the end card
  s += `<rect width="${W}" height="${H}" fill="#000" opacity="${prog(t, T7 - 1.2, T7)}"/>`;
  return s;
}

// ================= END CARD =================
function endCard(t) {
  const u = t - T_END_CARD;
  let s = `<rect width="${W}" height="${H}" fill="#08070f"/>`;
  s += lbl(W / 2, 240, 'The Pumpkin King and the Crate', '#FFE45C', 64, 'middle', prog(u, 0.2, 1));
  s += lbl(W / 2, 310, 'Vectors · Forces · Equilibrium · Motion', '#cdbfe6', 34, 'middle', prog(u, 0.6, 1.4));
  const lines = ['Distance = scalar (size) · Displacement = vector (size + direction)', 'Velocity = slope of x–t · Acceleration = slope of v–t', 'Add forces tip-to-tail to get the net force ΣF', 'ΣF = 0 → at rest, or moving at constant velocity', 'ΣF ≠ 0 → acceleration a = ΣF / m', 'Every action has an equal and opposite reaction (on the other object)', 'Moment = F × d · ΣF = 0 and ΣM = 0 → full equilibrium'];
  lines.forEach((l, i) => (s += lbl(W / 2, 420 + i * 72, l, '#f4efe6', 34, 'middle', prog(u, 1.6 + i * 0.9, 2.3 + i * 0.9))));
  if (CREDIT) s += lbl(W / 2, 990, CREDIT, '#9a8fb5', 30, 'middle', prog(u, 6, 7));
  return s + `<rect width="${W}" height="${H}" fill="#000" opacity="${prog(u, 12.8, 14)}"/>`;
}

// ================= MAIN =================
window.SCENE_INFO = { w: W, h: H, fps: FPS, dur: T_END };
window.STORY = { T5, T_CROSS, slowStartU, slowEndU, T_END_CARD, TAU_P, tBreak, tRest, tLetGo, T6, V6, TAU_STOP, X_STOP, EDGE, FRICTION_ONLY_STOP, T6_STOP, T7, T8, ICE, SAW, T_END };
const stage = document.getElementById('stage');
window.renderFrame = (t) => {
  window.FX = { k: [], m: [], e: [], cv: 0, strain: 0, slow: 0 };
  let s;
  if (t < T5) s = actSide(t);
  else if (t < T6) s = actTop(t);
  else if (t < T7) s = actCliff(t);
  else if (t < T8) s = actIce(t);
  else if (t < T_END_CARD) s = actSeesaw(t);
  else s = endCard(t);
  // crossfades between views
  let fade = Math.max(1 - prog(t, 0, 1.2), pulse(t, T5 - 0.5, T5 + 0.5), pulse(t, T6 - 0.4, T6 + 0.4));
  stage.innerHTML = BASE_DEFS + s + (fade > 0.01 ? `<rect width="${W}" height="${H}" fill="#000" opacity="${fade.toFixed(3)}"/>` : '');
};
const q = new URLSearchParams(location.search);
window.renderFrame(q.has('t') ? +q.get('t') : 0);
