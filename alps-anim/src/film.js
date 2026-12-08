// "คืนบนยอดเขา" — pilot episode. Hannibal's army, the night on the summit of the Alps (218 BC).
// Shots are drawn from one world (world.js); each shot has its own camera for 16:9 (h) and 9:16 (v).
// render.mjs sets window.VOICE = { L01: { dur, env: [mouth 0..1 per frame] }, ... } and then calls init().
// renderFrame(shotId, localTime) draws one frame of one shot. Subtitles are burned in (Thai + English).

const Q = new URLSearchParams(location.search);
const ASPECT = Q.get('aspect') === 'v' ? 'v' : 'h';
const W = ASPECT === 'v' ? 1080 : 1920, H = ASPECT === 'v' ? 1920 : 1080, FPS = 30;
const V = ASPECT === 'v';

let LINES = {}, SHOTS = [], SHOT = {};
const d = (id) => (window.VOICE && VOICE[id] ? VOICE[id].dur : 3);
function mouthOf(id, lt) { // lt: seconds since the line started
  const env = (window.VOICE && VOICE[id] && VOICE[id].env) || [];
  const f = Math.round(lt * FPS);
  if (f < 0 || f >= env.length) return 0;
  const a = env[Math.max(0, f - 1)], b = env[f], c = env[Math.min(env.length - 1, f + 1)];
  return clamp(((a + 2 * b + c) / 4) * 1.3);
}

// ---------- the camp layout ----------
const ELE_X = 420, KING_SPOT = 225, FIRE_A = -980, FIRE_B = -300, ROCK_X = 70;
const CREW = { // soldiers around each fire: [dx, dy(depth: - = behind), pose, face, seed]
  A: [[-120, -16, 'sit', 1, 3], [-40, -22, 'lie', 1, 8], [70, -18, 'sit', -1, 5], [140, -10, 'lie', -1, 12], [-150, 18, 'lie', 1, 2], [-60, 26, 'sit', 1, 9], [80, 24, 'sit', -1, 14], [160, 20, 'lie', -1, 1]],
  B: [[-130, -16, 'sit', 1, 6], [-40, -24, 'lie', 1, 11], [60, -20, 'sit', -1, 4], [150, -12, 'sit', -1, 15], [-140, 22, 'lie', 1, 7], [-50, 28, 'sit', 1, 10], [70, 26, 'sit', -1, 13], [150, 22, 'lie', -1, 16]],
};

// ---------- drawing the world ----------
function layerG(p, cam, inner) {
  const z = Math.pow(cam.z, p);
  return `<g transform="translate(${f1(W / 2 + (cam.sx || 0))} ${f1(H / 2 + (cam.sy || 0))}) scale(${z.toFixed(4)}) translate(${f1(-cam.x * p)} ${f1(-cam.y * p)})">${inner}</g>`;
}
const STARS = Array.from({ length: 220 }, (_, i) => [rnd(i) * 1.4 - 0.2, rnd(i + 500) * 0.75, 0.8 + rnd(i + 900) * 2.2, i]);
function sky(P, cam, t, spin = 0) {
  let s = `<rect width="${W}" height="${H}" fill="url(#skyG)"/>`;
  if (P.stars > 0.01) {
    let st = '';
    const ox = -cam.x * 0.02, oy = -cam.y * 0.02;
    for (const [x, y, r, i] of STARS) {
      const a = spin * 0.002, X = x * W, Y = y * H;
      const rx = W / 2 + (X - W / 2) * Math.cos(a) - (Y - H * 0.1) * Math.sin(a) + ox, ry = H * 0.1 + (X - W / 2) * Math.sin(a) + (Y - H * 0.1) * Math.cos(a) + oy;
      const tw = 0.6 + 0.4 * Math.sin(t * 2.1 + i);
      st += `<circle cx="${f1(rx)}" cy="${f1(ry)}" r="${f1(r * (V ? 1.1 : 1))}" fill="#fff" opacity="${f1(tw * P.stars * (0.4 + rnd(i + 77) * 0.6))}"/>`;
    }
    s += st;
  }
  return s;
}
function skyGrad(P) {
  return `<linearGradient id="skyG" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${P.skyTop}"/><stop offset="0.55" stop-color="${P.skyMid}"/><stop offset="1" stop-color="${P.skyLow}"/></linearGradient>`;
}

// Italy far below: only seen past the edge at dawn
function plainsLayer(P, tod) {
  const a = clamp((tod - 2.2) * 1.5);
  if (a <= 0) return '';
  let s = `<g opacity="${f1(a)}">`;
  s += `<path d="M 700 1600 L 900 300 Q 1100 180 1500 160 Q 3000 120 7000 150 L 7000 1600 Z" fill="#a9b98a"/>`;
  s += `<path d="M 900 1600 L 1050 340 Q 1300 230 1800 220 Q 3500 190 7000 210 L 7000 1600 Z" fill="#8fa86a"/>`;
  s += `<path d="M 1100 1600 L 1200 420 Q 1500 330 2200 320 Q 4000 290 7000 300 L 7000 1600 Z" fill="#7a9656"/>`;
  for (let k = 0; k < 30; k++) s += `<rect x="${1300 + (k % 10) * 520 + rnd(k) * 120}" y="${240 + Math.floor(k / 10) * 60 + rnd(k + 5) * 30}" width="${60 + rnd(k + 9) * 90}" height="18" fill="${k % 2 ? '#b8c47c' : '#c9b16a'}" opacity="0.7"/>`; // fields
  for (let k = 0; k < 9; k++) s += `<path d="M ${1300 + k * 600} ${300 + (k % 3) * 40} q 200 -20 420 6" stroke="#c9d39a" stroke-width="6" fill="none" opacity="0.6"/>`;
  s += `<path d="M 1400 420 Q 2300 360 2900 420 T 4700 380 T 7000 420" stroke="#d7ecff" stroke-width="10" fill="none" opacity="0.8"/>`; // the river Po, catching the light
  return s + '</g>';
}

// A full camp frame. st: see shots below.
function camp(st, t) {
  const P = pal(st.tod);
  const cam = { ...st.cam };
  if (st.shake) { cam.sx = Math.sin(t * 60) * st.shake * 14; cam.sy = Math.cos(t * 47) * st.shake * 10; }
  let defs = skyGrad(P) +
    `<radialGradient id="fireGlow"><stop offset="0" stop-color="#ffb35c" stop-opacity="0.75"/><stop offset="0.45" stop-color="#ff7b2a" stop-opacity="0.28"/><stop offset="1" stop-color="#ff5a1a" stop-opacity="0"/></radialGradient>` +
    `<radialGradient id="heatG"><stop offset="0" stop-color="#ff9a3c" stop-opacity="0.6"/><stop offset="1" stop-color="#ff5a1a" stop-opacity="0"/></radialGradient>` +
    `<radialGradient id="frostG"><stop offset="0" stop-color="#bfe3ff" stop-opacity="0.7"/><stop offset="1" stop-color="#7fb8ff" stop-opacity="0"/></radialGradient>` +
    `<linearGradient id="hazeG" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${P.haze}" stop-opacity="0.9"/><stop offset="1" stop-color="${P.haze}" stop-opacity="0"/></linearGradient>` +
    `<radialGradient id="sunG"><stop offset="0" stop-color="#fffbe6"/><stop offset="0.25" stop-color="#ffe7a0" stop-opacity="0.9"/><stop offset="1" stop-color="#ffb46b" stop-opacity="0"/></radialGradient>` +
    `<radialGradient id="vig" cx="50%" cy="50%" r="75%"><stop offset="0.55" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity="${f1(0.55 + P.night * 0.2)}"/></radialGradient>` +
    `<filter id="tintF" color-interpolation-filters="sRGB"><feColorMatrix type="matrix" values="${tintMatrix(P.tint)}"/></filter>` +
    `<filter id="tintK" color-interpolation-filters="sRGB"><feColorMatrix type="matrix" values="${tintMatrix(mix(P.tint, '#ffffff', 0.45))}"/></filter>`;
  let s = sky(P, cam, t, st.spin || 0);
  // sun at dawn, rising behind the far peaks on the right (east, towards Italy)
  if (st.tod > 2.3) {
    const u = clamp((st.tod - 2.3) / 0.7);
    s += layerG(0.06, cam, `<circle cx="2300" cy="${f1(lerp(-80, -420, u))}" r="${f1(V ? 520 : 460)}" fill="url(#sunG)" opacity="${f1(u)}"/>`);
  }
  s += layerG(0.12, cam, farLayer(P));
  s += layerG(0.4, cam, midLayer(P) + (st.torches ? torchLine(t, st.torches) : ''));
  s += layerG(0.3, cam, plainsLayer(P, st.tod));
  // cliff with the moon behind it and whatever stands on its crest
  let cl = '';
  if (P.night > 0.2) cl += `<circle cx="-1520" cy="-1720" r="120" fill="#f4f1de" opacity="${f1(P.night)}"/><circle cx="-1560" cy="-1740" r="20" fill="#e2dcc0" opacity="${f1(P.night * 0.6)}"/><circle cx="-1480" cy="-1690" r="13" fill="#e2dcc0" opacity="${f1(P.night * 0.6)}"/><circle cx="-1520" cy="-1720" r="240" fill="#f4f1de" opacity="${f1(P.night * 0.08)}"/>`;
  cl += cliffLayer(P, t);
  if (st.crest) cl += crestFigures({ ...st.crest, P }, t);
  s += layerG(0.75, cam, cl);
  // ground plane with everything in camp
  s += layerG(1, cam, groundLayer(P, t) + campLife(st, t, P));
  // falling snow in screen space
  s += snowfall(t, st.snow ?? 0.5, st.wind ?? 1);
  if (st.white) s += `<rect width="${W}" height="${H}" fill="#f4f6ff" opacity="${f1(st.white)}"/>`;
  s += `<rect width="${W}" height="${H}" fill="url(#vig)"/>`;
  if (st.dim) s += `<rect width="${W}" height="${H}" fill="#05060f" opacity="${f1(st.dim)}"/>`;
  return { defs, svg: s };
}
function tintMatrix(c) {
  const [r, g, b] = hex(c).map((v) => (v / 255).toFixed(3));
  return `${r} 0 0 0 0  0 ${g} 0 0 0  0 0 ${b} 0 0  0 0 0 1 0`;
}

// distant torches: the rear of the army still climbing the pass at dusk
function torchLine(t, a) {
  let s = '';
  for (let k = 0; k < 60; k++) {
    const u = ((k / 60) + t * 0.004) % 1;
    const x = lerp(-2600, 900, u) + Math.sin(u * 30) * 120, y = lerp(260, -260, u) + Math.cos(u * 30) * 40;
    s += `<circle cx="${f1(x)}" cy="${f1(y)}" r="${f1(5 + rnd(k) * 3)}" fill="#ffcf70" opacity="${f1(a * (0.5 + 0.5 * Math.sin(t * 6 + k)))}"/>`;
  }
  return s;
}

// figures on the cliff crest at 3 a.m.: black shapes first, then moonlight shows they are ibex
function crestFigures(c, t) {
  let s = '';
  const lit = clamp(c.lit || 0);
  const goats = [[-1660, 0.9, 0], [-1500, 1.1, 1], [-1380, 0.8, 2]];
  for (const [x, sc, i] of goats) {
    const y = CREST(x) + 4;
    const shift = Math.sin(t * 0.8 + i * 2) * 10 * (c.move || 0) + (i === 1 ? (c.step || 0) * 60 : 0);
    // hidden behind the crest: only heads and horns show, which read as helmets and spear tips in the dark
    const rise = i === 1 ? (c.step || 0) : 0;
    const g = ibex(x + shift, y + (1 - rise) * 58, { s: sc, t, head: 0.6 + 0.4 * Math.sin(t * 0.9 + i), bleat: i === 1 ? c.bleat || 0 : 0 });
    s += `<g opacity="${f1(c.show ?? 1)}"><g filter="url(#silF)">${g}</g><g opacity="${f1(i === 1 ? lit : lit * 0.5)}">${g}</g></g>`;
  }
  // the crest lip drawn again in front of them
  const lip = CLIFF.filter((p) => p[0] >= -1900 && p[0] <= -1150 && p[1] < -1000);
  s += `<path d="M ${lip.map((p) => `${f1(p[0])} ${f1(p[1])}`).join(' L ')} L ${f1(lip[lip.length - 1][0])} -900 L ${f1(lip[0][0])} -900 Z" fill="${c.P.cliff}"/>`;
  s += `<path d="M ${lip.map((p) => `${f1(p[0])} ${f1(p[1] - 4)}`).join(' L ')}" stroke="${c.P.midSnow}" stroke-width="16" fill="none" stroke-linejoin="round"/>`;
  return s;
}

function campLife(st, t, P) {
  let back = '', mid = '', front = '', glow = '';
  const fi = st.fire ?? 1;
  // background elephants
  for (const [x, f, sd] of [[-1800, 1, 0], [1220, -1, 1]]) {
    const e = elephant(x, groundY(x) - 20, { t: t + sd * 3, face: f, s: 0.78, crouch: st.eleBackStand ? 0 : 1, eye: st.eleBackStand ? 'open' : 'closed', skin: '#7f7a8a' });
    back += e.svg;
  }
  back += standard(-620, groundY(-620), t) + standard(1450, groundY(1450), t);
  for (const [x, l] of [[-1240, -8], [-1210, 6], [-660, 10], [-120, -6], [880, 4], [905, -9]]) back += spear(x, groundY(x) + 4, l);
  back += shield(-1180, groundY(-1180) - 30) + shield(-700, groundY(-700) - 26, 40, '#3a4a6a') + shield(930, groundY(930) - 28, 44, '#6a4a2a');
  back += pack(-1320, groundY(-1320) + 6) + pack(-520, groundY(-520) + 8, 0.9) + pack(980, groundY(980) + 10) + amphora(-1360, groundY(-1360) + 8) + amphora(-560, groundY(-560) + 10);
  // the two fire circles
  for (const [key, fx] of [['A', FIRE_A], ['B', FIRE_B]]) {
    const crew = CREW[key];
    let behind = '', infront = '';
    crew.forEach(([dx, dy, pose, face, seed], i) => {
      let x = fx + dx, y = groundY(fx + dx) + dy;
      if (key === 'B' && st.gap !== undefined && (i === 5 || i === 6)) x += (i === 5 ? 1 : -1) * 0 + (i === 5 ? -30 : 30) * (1 - st.gap);
      if (key === 'B' && st.bump && i === 6) x += st.bump * 26;
      const alert = st.alert || 0;
      const p = alert > 0.4 && pose === 'lie' ? 'sit' : pose;
      const sv = (pose === 'lie' ? hide(x, y + 2, 170) : hide(x, y + 2, 110)) + soldier(x, y, p, { face, seed, t, alert, s: dy < 0 ? 0.92 : 1.04, spear: alert > 0.6 && seed % 2 === 0 });
      if (dy < 0) behind += sv; else infront += sv;
    });
    mid += behind + fire(fx, groundY(fx) + 2, t + fx, 1.1, P, fi) + infront;
    if (st.heat) glow += `<ellipse cx="${fx}" cy="${groundY(fx) - 60}" rx="${f1(260 + Math.sin(t * 2 + fx) * 14)}" ry="140" fill="url(#heatG)" opacity="${f1(st.heat * (0.75 + 0.25 * Math.sin(t * 3 + fx)))}" style="mix-blend-mode:screen"/>` + heatWisps(fx, groundY(fx) - 120, t, st.heat);
    glow += fireGlow(fx, groundY(fx), 520, 0.55 * fi * (0.35 + P.night * 0.65), t + fx);
  }
  // the dawn crowd at the edge
  if (st.crowd) {
    for (let k = 0; k < 18; k++) {
      const row = k % 3, x = 1000 + Math.floor(k / 3) * 70 + rnd(k) * 50 + row * 22, y = groundY(x) + 6 - row * 14;
      const cheer = st.cheer ? Math.max(0, Math.sin(t * 9 + k)) * st.cheer * 18 : 0;
      mid += `<g opacity="${f1(st.crowd)}" transform="translate(0 ${f1(-cheer)})">${soldier(x, y, 'stand', { face: 1, seed: k * 7 + 3, t, spear: rnd(k + 40) > 0.5, s: 0.86 + rnd(k + 20) * 0.2 - row * 0.04 })}</g>`;
    }
  }
  if (st.han) mid += rock(1590, groundY(1590) + 6, 210, 130, P) + hannibalSide(1590, groundY(1590) - 118, st.han);
  // the rock that falls from the cliff
  if (st.rock !== undefined) front += fallingRock(st.rock, t, P);
  // the main elephant and the king
  const E = elephant(ELE_X, groundY(ELE_X) + 4, { t, face: -1, ...(st.ele || {}) });
  let kingSvg = '';
  if (st.king) {
    const k = st.king, kx = k.x ?? KING_SPOT;
    kingSvg = kingR(kx, groundY(kx) + (k.dy || 0), { t, ...k });
    if (k.frost) kingSvg = `<g transform="translate(${f1(Math.sin(t * 50) * 3 * k.frost)} 0)">${kingSvg}</g>` + frostOn(kx, groundY(kx), k.frost, t);
  }
  if (st.vet) front += `<g filter="url(#tintF)">${veteran(st.vet.x, groundY(st.vet.x) + 4, { t, ...st.vet })}</g>`;
  const chars = `<g filter="url(#tintF)">${back + mid}</g>`;
  const eleK = st.kingBehind ? `<g filter="url(#tintK)">${kingSvg}</g><g filter="url(#tintF)">${E.svg}</g>` : `<g filter="url(#tintF)">${E.svg}</g><g filter="url(#tintK)">${kingSvg}</g>`;
  let extra = st.extra ? st.extra(t, E) : '';
  return chars + eleK + front + extra + glow + (st.kingGlow ? fireGlow(KING_SPOT, groundY(KING_SPOT), 300, st.kingGlow, t) : '');
}

function heatWisps(x, y, t, a) {
  let s = '';
  for (let k = 0; k < 7; k++) {
    const u = (t * 0.35 + k / 7) % 1;
    const xx = x + (k - 3) * 60 + Math.sin(u * 8 + k) * 16;
    s += `<path d="M ${f1(xx)} ${f1(y - u * 200)} q 12 -24 0 -48 q -12 -24 0 -48" stroke="#ffb066" stroke-width="6" fill="none" stroke-linecap="round" opacity="${f1(a * 0.6 * Math.sin(u * Math.PI))}" style="mix-blend-mode:screen"/>`;
  }
  return s;
}
// cold seeping in: ice crystals grow round him and orange heat wisps sink into the snow
function frostOn(x, y, a, t) {
  let s = `<ellipse cx="${x}" cy="${y - 40}" rx="200" ry="90" fill="url(#frostG)" opacity="${f1(a)}" style="mix-blend-mode:screen"/>`;
  for (let k = 0; k < 9; k++) {
    const xx = x - 150 + k * 38, g = clamp(a * 1.4 - k * 0.04);
    s += `<g transform="translate(${xx} ${y + 4}) scale(${f1(g)})" opacity="${f1(g)}"><path d="M 0 0 L 0 -26 M -10 -8 L 0 -16 L 10 -8 M -8 -18 L 0 -24 L 8 -18" stroke="#e8f6ff" stroke-width="3.5" fill="none" stroke-linecap="round"/></g>`;
  }
  for (let k = 0; k < 6; k++) {
    const u = (t * 0.5 + k / 6) % 1;
    s += `<path d="M ${x - 90 + k * 36} ${f1(y - 50 + u * 90)} q 8 10 0 20" stroke="#ff9a4a" stroke-width="5" fill="none" opacity="${f1(a * 0.8 * Math.sin(u * Math.PI))}"/>`;
  }
  return s;
}

function fallingRock(u, t, P) { // u = seconds since impact (negative = still falling)
  let s = '';
  const sx = -500, sy = -1200;
  if (u < 0) {
    const k = clamp(1 + u / 0.45); // 0.45 s fall
    const x = lerp(sx, ROCK_X, k), y = lerp(sy, groundY(ROCK_X) - 40, k * k);
    s += `<g transform="translate(${f1(x)} ${f1(y)}) rotate(${f1(k * 400)})"><path d="M -46 -10 L -20 -44 L 30 -40 L 50 0 L 20 38 L -36 30 Z" fill="#4a4558" stroke="${INK}" stroke-width="6"/><path d="M -20 -44 L 30 -40 L 10 -10 Z" fill="#6b6680"/></g>`;
    for (let i = 1; i < 5; i++) { const kk = clamp(k - i * 0.06); s += `<circle cx="${f1(lerp(sx, ROCK_X, kk))}" cy="${f1(lerp(sy, groundY(ROCK_X) - 40, kk * kk))}" r="${10 - i * 2}" fill="#dfe6ff" opacity="0.35"/>`; }
  } else {
    const gy = groundY(ROCK_X);
    s += `<g transform="translate(${ROCK_X} ${gy - 18}) rotate(20)"><path d="M -46 -10 L -20 -44 L 30 -40 L 50 0 L 20 38 L -36 30 Z" fill="#4a4558" stroke="${INK}" stroke-width="6"/><path d="M -20 -44 L 30 -40 L 10 -10 Z" fill="#6b6680"/></g>`;
    s += `<path d="M ${ROCK_X - 80} ${gy + 4} Q ${ROCK_X} ${gy - 24} ${ROCK_X + 80} ${gy + 4} Z" fill="${P.snow}"/>`;
    if (u < 1.4) {
      for (let k = 0; k < 26; k++) {
        const a = -Math.PI * (0.1 + rnd(k) * 0.8), v = 300 + rnd(k + 3) * 500;
        const x = ROCK_X + Math.cos(a) * v * u, y = gy - 20 + Math.sin(a) * v * u + 700 * u * u;
        if (y > gy + 10) continue;
        s += `<circle cx="${f1(x)}" cy="${f1(y)}" r="${f1(4 + rnd(k + 9) * 8)}" fill="#f4f6ff" opacity="${f1(1 - u / 1.4)}"/>`;
      }
      s += `<ellipse cx="${ROCK_X}" cy="${gy - 40}" rx="${f1(50 + u * 160)}" ry="${f1(24 + u * 50)}" fill="#f4f6ff" opacity="${f1(0.22 * (1 - u / 1.4))}"/>`;
    }
  }
  return s;
}

const FLAKES = Array.from({ length: 170 }, (_, i) => [rnd(i * 2 + 1), rnd(i * 3 + 7), 0.4 + rnd(i * 5 + 3) * 1.6, i]);
function snowfall(t, amt, wind) {
  if (amt <= 0) return '';
  let s = '';
  const n = Math.round(FLAKES.length * clamp(amt));
  for (let j = 0; j < n; j++) {
    const [a, b, z, i] = FLAKES[j];
    const sp = 60 + z * 90;
    const x = ((a * (W + 200) + t * sp * 0.6 * wind + Math.sin(t * 1.3 + i) * 24) % (W + 200)) - 100;
    const y = ((b * (H + 100) + t * sp) % (H + 100)) - 50;
    s += `<circle cx="${f1(x)}" cy="${f1(y)}" r="${f1(z * (V ? 3.4 : 3))}" fill="#fff" opacity="${f1(0.35 + z * 0.3)}"/>`;
  }
  return s;
}

// ---------- the king up close (front view) ----------
// o: king() options (eyes, mouth, armL, armR, ...), snow: snow on his head 0..1; placement keys x,y,s are fractions of the frame
function kingFront(o, t) {
  const sc = o.s ?? (V ? 1.25 : 1.05), x = (o.x ?? 0.5) * W, y = (o.y ?? (V ? 0.6 : 0.56)) * H;
  let s = `<g transform="translate(${f1(x)} ${f1(y)}) scale(${sc}) rotate(${o.rot || 0})"><g filter="url(#tintK)">${king({ t, wind: 0.4, ...o })}`;
  s += `<g transform="rotate(${o.tilt || 0} 0 150)">${snowCap(o.snow ?? 0)}</g></g>`;
  s += breath(160, 60, t, 1, 0.2, 2.2);
  return s + '</g>';
}

// ---------- subtitles and the title ----------
let MEASURE = null;
function textW(s, size, weight) {
  if (!MEASURE) MEASURE = document.createElement('canvas').getContext('2d');
  MEASURE.font = `${weight} ${size}px Kanit`;
  return MEASURE.measureText(s).width;
}
function wrap(s, size, weight, maxW) {
  const words = s.split(' '), out = [];
  let cur = '';
  for (const w of words) {
    const tryS = cur ? cur + ' ' + w : w;
    if (textW(tryS, size, weight) > maxW && cur) { out.push(cur); cur = w; } else cur = tryS;
  }
  if (cur) out.push(cur);
  return out;
}
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
function subtitle(line, a) {
  if (!line || a <= 0) return '';
  const thS = V ? 54 : 50, enS = V ? 36 : 32, maxW = V ? 960 : 1500;
  const th = wrap(line.th, thS, 800, maxW), en = wrap(line.en, enS, 500, maxW);
  const lh = thS * 1.32, le = enS * 1.3;
  const total = th.length * lh + en.length * le;
  let y = (V ? H * 0.745 : H - 46) - total + thS;
  let s = `<g opacity="${f1(a)}">`;
  for (const l of th) { s += `<text x="${W / 2}" y="${f1(y)}" class="sub" font-size="${thS}" font-weight="800" fill="#ffffff" stroke-width="${thS * 0.16}">${esc(l)}</text>`; y += lh; }
  y += 4 - lh + le;
  for (const l of en) { s += `<text x="${W / 2}" y="${f1(y)}" class="sub" font-size="${enS}" font-weight="500" fill="#ffe7a3" stroke-width="${enS * 0.16}">${esc(l)}</text>`; y += le; }
  return s + '</g>';
}
function titleCard(a, t, top = false) {
  if (a <= 0) return '';
  const T = window.TITLE || { th: '', en: '' };
  const thS = V ? 86 : 96, enS = V ? 40 : 44;
  const th = wrap(T.th, thS, 800, V ? 960 : 1600), en = wrap(T.en, enS, 500, V ? 960 : 1600);
  const pop = easeOutBack(clamp(a * 1.4));
  const cy = top ? (V ? H * 0.2 : H * 0.2) : H * 0.42;
  let y = cy - ((th.length - 1) * thS * 1.15) / 2;
  let s = `<g opacity="${f1(clamp(a))}" transform="translate(${W / 2} ${f1(cy)}) scale(${f1(lerp(0.9, 1, pop))}) translate(${-W / 2} ${f1(-cy)})">`;
  s += `<rect x="0" y="${f1(cy - thS * (th.length * 0.6 + 0.6))}" width="${W}" height="${f1(thS * (th.length * 1.15 + 1.6) + en.length * enS * 1.3)}" fill="#05060f" opacity="0.35"/>`;
  for (const l of th) { s += `<text x="${W / 2}" y="${f1(y + thS * 0.35)}" class="sub" font-size="${thS}" font-weight="800" fill="#ffffff" stroke-width="${thS * 0.12}">${esc(l)}</text>`; y += thS * 1.15; }
  y += enS * 0.4;
  for (const l of en) { s += `<text x="${W / 2}" y="${f1(y)}" class="sub" font-size="${enS}" font-weight="500" fill="#ffd27a" stroke-width="${enS * 0.14}">${esc(l)}</text>`; y += enS * 1.3; }
  return s + '</g>';
}

// ---------- shots ----------
// Each shot: id, say: [[lineId, at]], tail (s after the last line) or dur, sfx: [[name, at, gain]], f(lt) -> { st (camp state) | front, overlay }
// cam(lt) returns {x, y, z} for the current aspect; c(h, v) picks per aspect.
const c = (h, v) => (V ? v : h);
const kp = (o) => ({ eyes: 'happy', ...o }); // king rig defaults
// a king lying down on his back by the elephant: rig rotated, feet towards +x
const LYING = { rot: -90, face: -1, dy: -32, hipDY: 0, feet: [[70, 0, 0], [-60, 0, 0]], hands: [[120, -560], [-60, -600]], cape: 0 };

function buildShots() {
  SHOTS = [
    // 1 — cold open at 3 a.m.: a rock smashes down beside the sleeping king; shapes on the cliff
    { id: 'S01', say: [['L01', 1.7]], tail: 0.7, sfx: [['wind_hi', 0, 0.8], ['rock_whistle', 0.25, 0.7], ['crash', 0.7, 1], ['trumpet', 1.0, 0.8], ['heartbeat', 2.6, 0.4]],
      f: (lt) => {
        const tilt = prog(lt, 1.9, 6.2);
        return { st: { tod: 2, snow: 0.35, alert: prog(lt, 0.9, 1.6), rock: lt - 0.7, shake: Math.max(0, 1 - Math.abs(lt - 0.75) * 3) * 0.8,
          crest: { show: 1, lit: 0, move: 1 },
          ele: { crouch: 1, eye: lt < 0.75 ? 'closed' : 'wide', trunk: lt > 0.8 ? [190 + Math.sin(lt * 7) * 6, -720] : undefined, ear: lt > 0.8 ? 1 : 0 },
          king: kp({ ...LYING, eyes: lt < 0.75 ? 'blink' : 'wow', blink: lt < 0.75 ? 1 : 0, eyeDY: -24, eyeDX: -30 }),
          cam: (() => {
            const a = { x: c(180, 200), y: c(-100, -150), z: c(2.0, 1.9) }, b = { x: c(-1795, -2000), y: c(-1733, -1501), z: c(1.0, 0.85) };
            const u = easeInOut(tilt);
            return { x: lerp(a.x, b.x, u), y: lerp(a.y, b.y, u), z: Math.exp(lerp(Math.log(a.z), Math.log(b.z), u)) };
          })() } };
      } },
    // 2 — close on the king: "and this is only my first night" — then a gust whites out the frame
    { id: 'S02', say: [['L02', 0.45]], tail: 1.0, sfx: [['gust', 2.0, 0.9]],
      f: (lt, sh) => {
        const w = prog(lt, sh.dur - 0.9, sh.dur);
        return { st: { tod: 2, snow: 0.6 + w, alert: 1, rock: 9, ele: { crouch: 1, eye: 'open' }, cam: { x: 200, y: -260, z: 3.4 }, dim: 0.35, white: w },
          front: { eyes: lt < 0.4 ? 'wow' : 'round', eyeDY: lerp(-26, 0, prog(lt, 0.1, 0.6)), mouth: mouthOf('L02', lt - 0.45), snow: 1, armL: [-300, 560, [-40, 0]], armR: [300, 560, [40, 0]] } };
      } },
    // 3 — the title over the whole range at dusk; the rear of the army is still climbing with torches
    { id: 'S03', say: [['L03', 0.7]], tail: 1.4, title: true, sfx: [['wind_lo', 0, 0.8], ['pad', 0, 0.8]],
      f: (lt, sh) => {
        const u = prog(lt, 0, sh.dur);
        return { st: { tod: lerp(0, 0.12, u), snow: 0.25, torches: 1, white: 1 - prog(lt, 0, 0.6), fire: 0.5,
          cam: { x: lerp(c(-300, -200), c(0, 80), easeInOut(u)), y: lerp(c(-700, -900), c(-260, -420), easeInOut(u)), z: lerp(c(0.42, 0.36), c(0.7, 0.62), easeInOut(u)) } },
          title: clamp(prog(lt, 0.5, 1.3) - prog(lt, sh.dur - 1.0, sh.dur - 0.2)) };
      } },
    // 4 — flashback to dusk: the king wakes up in the snow to warm air in his face — a trunk
    { id: 'S04', say: [['L04', 2.6]], tail: 0.9, sfx: [['puff', 0.4, 0.7], ['puff', 1.3, 0.8], ['boing', 1.75, 0.5], ['dots', 2.3, 0.4]],
      f: (lt) => {
        const sit = easeOutBack(prog(lt, 1.6, 2.2));
        return { st: { tod: 0.15 + lt * 0.012, snow: 0.3, fire: 0.6,
          ele: { crouch: 0.35, eye: 'open', lookX: 2, trunk: [lerp(310, 250, prog(lt, 0, 1.4)), lerp(-120, -110 + (1 - sit) * 60, prog(lt, 1, 2))] },
          king: kp(sit < 0.05 ? { ...LYING, eyes: lt < 0.75 ? 'blink' : 'round', blink: lt < 0.75 ? 1 : 0 } : { face: -1, rot: lerp(-90, 0, sit), dy: lerp(-32, 0, sit), hipDY: lerp(0, 200, sit), feet: [[lerp(70, 160, sit), 0, 0], [lerp(-60, 120, sit), 0, 0]], hands: [[120, lerp(-560, -380, sit)], [-60, -420]], eyes: lt > 2.25 ? 'wow' : 'round', cape: 0 }),
          cam: { x: c(230, 240), y: c(-110, -160), z: c(3.4, 3.0) } } };
      } },
    // 5 — pull back: the camp at dusk turning to night; fires catch
    { id: 'S05', say: [['L05', 1.1]], tail: 1.2, sfx: [['fire_bed', 0, 0.6]],
      f: (lt, sh) => {
        const u = easeInOut(prog(lt, 0, sh.dur));
        return { st: { tod: lerp(0.25, 0.7, u), snow: 0.3, fire: lerp(0.6, 1, u), ele: { crouch: 0.35, eye: 'open' },
          king: kp({ face: -1, hipDY: 200, feet: [[160, 0, 0], [120, 0, 0]], hands: [[120, -380], [-60, -420]], eyes: 'tired', cape: 0 }),
          cam: { x: lerp(230, c(-380, -260), u), y: lerp(c(-110, -160), c(-250, -420), u), z: Math.exp(lerp(Math.log(c(3.4, 3.0)), Math.log(c(0.9, 0.72)), u)) } } };
      } },
    // 6 — "nobody sleeps alone": he tries to squeeze into the fire circle and is shouldered out, twice
    { id: 'S06', say: [['L06', 5.0]], tail: 0.6, sfx: [['steps', 0.2, 0.6], ['bump', 1.9, 0.8], ['boing', 2.0, 0.6], ['steps', 2.6, 0.5], ['bump', 4.05, 0.9], ['boing', 4.15, 0.7]],
      f: (lt) => {
        const x = track([[0, 160], [1.6, -150], [1.9, -150], [2.2, -60, 'out'], [2.8, -60], [3.6, -230, 'in'], [4.05, -230], [4.5, -40, 'out']])(lt);
        const speed = Math.abs(track([[0, 0], [0.3, 1.2], [1.5, 1.2], [1.6, 0], [2.8, 0], [3.0, 1.8], [3.6, 2.2], [3.7, 0]])(lt));
        const hit = Math.max(pulse(lt, 1.85, 2.3), pulse(lt, 4.0, 4.5));
        return { st: { tod: lerp(0.7, 0.9, prog(lt, 0, 7)), snow: 0.3, gap: lt < 3.8 ? 1 : 1 - prog(lt, 3.7, 3.95), bump: pulse(lt, 1.8, 2.3),
          ele: { crouch: 1, eye: 'half' },
          king: kp({ x, d: x / 100, face: -1, speed, squash: 1 - hit * 0.2, hop: (lt > 4 && lt < 4.6 ? Math.sin(prog(lt, 4.0, 4.5) * Math.PI) * 30 : 0), lean: -hit * 12, eyes: hit > 0.2 ? 'angry' : lt > 4.6 ? 'sad' : 'happy', cape: 0.2 + speed * 0.2 }),
          cam: { x: c(-220, -200), y: c(-160, -230), z: c(2.1, 1.75) } } };
      } },
    // 7 — the huddles glow: one body ≈ a 100 W bulb
    { id: 'S07', say: [['L07', 0.5]], tail: 0.8, sfx: [['fire_bed', 0, 0.7], ['warm', 0.4, 0.5]],
      f: (lt, sh) => {
        const u = prog(lt, 0, sh.dur);
        return { st: { tod: 1, snow: 0.25, heat: prog(lt, 0.8, 2.2), ele: { crouch: 1, eye: 'closed' }, king: kp({ x: -40, face: -1, eyes: 'sad', cape: 0 }),
          cam: { x: lerp(c(-1050, -1000), c(-330, -330), easeInOut(u)), y: c(-150, -230), z: c(1.7, 1.45) } } };
      } },
    // 8 — the king alone on bare snow: the ground drinks his heat
    { id: 'S08', say: [['L08', 0.7]], tail: 0.6, sfx: [['wind_lo', 0, 0.7], ['shiver', 2.2, 0.6], ['freeze', 2.4, 0.5]],
      f: (lt) => ({ st: { tod: 1.05, snow: 0.45, ele: { crouch: 1, eye: 'closed' },
          king: kp({ ...LYING, x: -40, eyes: 'tired', blink: (lt % 2.6) > 2.45 ? 1 : 0, frost: prog(lt, 0.6, 4.5) }),
          cam: { x: c(-30, -40), y: c(-70, -120), z: lerp(c(2.6, 2.3), c(3.0, 2.7), prog(lt, 0, 6)) } } }) },
    // 9 — so he picked the warmest spot in camp: tucked under the elephant's head, the trunk curls round
    { id: 'S09', say: [['L09', 2.6]], tail: 1.4, sfx: [['steps', 0.6, 0.5], ['puff', 2.0, 0.6], ['sigh', 3.6, 0.5]],
      f: (lt) => {
        const up = easeOutCubic(prog(lt, 0, 0.6)), x = lerp(-40, KING_SPOT, easeInOut(prog(lt, 0.55, 2.0)));
        const sitDown = easeInOut(prog(lt, 2.0, 2.5));
        const lie = up < 1 ? { ...LYING, x: -40, rot: lerp(-90, 0, up), dy: lerp(-32, 0, up), feet: [[70 * (1 - up), 0, 0], [-60 * (1 - up), 0, 0]] } : {};
        return { st: { tod: 1.08, snow: 0.35, kingGlow: 0.25 * sitDown, ele: { crouch: 1, eye: lt > 3 ? 'half' : 'open', trunk: lt > 2.3 ? [lerp(300, 120, prog(lt, 2.3, 3.2)), lerp(-60, -60, 1)] : undefined },
          king: kp({ x, face: 1, d: x / 100, speed: lt > 0.6 && lt < 2 ? 1.1 : 0, hipDY: sitDown * 200, feet: sitDown > 0 ? [[160 * sitDown, 0, 0], [120 * sitDown, 0, 0]] : undefined, eyes: lt > 3 ? 'happy' : 'tired', cape: 0, ...lie }),
          cam: { x: lerp(c(60, 80), c(230, 230), prog(lt, 0.4, 2.4)), y: c(-150, -190), z: c(2.5, 2.2) } } };
      } },
    // 10 — the veteran walks over: "stuff straw in your boots" — and throws a bundle in his face
    { id: 'S10', say: [['L10', 0.7]], tail: 1.6, sfx: [['steps', 0, 0.5], ['throw', 5.95, 0.6], ['straw', 6.45, 0.9]],
      f: (lt, sh) => {
        const vx = lerp(-260, -40, easeOutCubic(prog(lt, 0, 0.7)));
        const thr = prog(lt, 5.75, 6.15);
        const fly = prog(lt, 6.0, 6.45);
        const bundle = (x, y, r) => `<g transform="translate(${f1(x)} ${f1(y)}) rotate(${f1(r)})"><ellipse rx="34" ry="16" fill="#d9b45a" stroke="${INK}" stroke-width="4"/><path d="M -30 -6 L 30 -10 M -28 4 L 32 2 M -30 12 L 28 10" stroke="#a8842e" stroke-width="3"/><path d="M -4 -16 L -4 16" stroke="#7a4a20" stroke-width="5"/></g>`;
        const [hx, hy] = rigToWorld(KING_SPOT, groundY(KING_SPOT), 1, 14, RIG.headY + 200, 0);
        return { st: { tod: 1.1, snow: 0.3, ele: { crouch: 1, eye: 'half', trunk: [120, -60] },
          vet: { x: vx, face: 1, mouth: mouthOf('L10', lt - 0.7), hand: thr > 0 && thr < 1 ? [lerp(-30, 70, thr), lerp(-260, -200, thr)] : [30, -120], holding: fly <= 0 ? bundle(0, 0, 0) : '' },
          king: kp({ face: 1, hipDY: 200, feet: [[160, 0, 0], [120, 0, 0]], eyes: fly >= 1 ? 'squint' : lt > 1 ? 'round' : 'tired', hands: [[220, -400], [-60, -420]], cape: 0 }),
          extra: () => (fly > 0 && fly < 1 ? bundle(lerp(vx + 70, hx, fly), lerp(groundY(vx) - 200, hy, fly) - Math.sin(fly * Math.PI) * 120, fly * 540) : fly >= 1 ? bundle(hx - 8, hy + 4 + prog(lt, 6.5, 7.2) * 60, 30) : ''),
          cam: { x: c(90, 100), y: c(-170, -220), z: c(2.0, 1.7) } } };
      } },
    // 11 — insert: gloved hands stuffing straw into a frosted boot
    { id: 'S11', say: [['L11', 0.35]], tail: 0.5, sfx: [['straw', 0.4, 0.6], ['straw', 1.6, 0.5], ['straw', 2.9, 0.5], ['straw', 4.1, 0.4]],
      f: (lt) => ({ st: { tod: 1.1, snow: 0.2, ele: { crouch: 1 }, cam: { x: 250, y: -60, z: 3.2 }, dim: 0.72 }, overlay: bootInsert(lt) }) },
    // 12 — "and rub oil on" — a flask arcs across
    { id: 'S12', say: [['L12', 0.4]], tail: 0.5, sfx: [['throw', 2.6, 0.5], ['catch', 3.15, 0.7]],
      f: (lt) => {
        const fly = prog(lt, 2.6, 3.15);
        const flask = (x, y, r) => `<g transform="translate(${f1(x)} ${f1(y)}) rotate(${f1(r)})"><path d="M -10 -36 L 10 -36 L 12 -24 Q 30 -10 28 12 Q 24 30 0 32 Q -24 30 -28 12 Q -30 -10 -12 -24 Z" fill="#8a5a2a" stroke="${INK}" stroke-width="4"/><rect x="-8" y="-46" width="16" height="12" fill="#5a3a1a" stroke="${INK}" stroke-width="3"/><path d="M -20 4 Q 0 12 20 4" stroke="#c9a24a" stroke-width="4" fill="none"/></g>`;
        const [hx, hy] = rigToWorld(KING_SPOT, groundY(KING_SPOT), 1, 220, -560, 0);
        return { st: { tod: 1.12, snow: 0.3, ele: { crouch: 1, eye: 'half', trunk: [120, -60] },
          vet: { x: -40, face: 1, mouth: mouthOf('L12', lt - 0.4), hand: fly > 0 ? [80, -210] : [40, -150], holding: fly <= 0 ? flask(0, 0, 20) : '' },
          king: kp({ face: 1, hipDY: 200, feet: [[160, 0, 0], [120, 0, 0]], eyes: 'round', hands: [[fly >= 1 ? 220 : 160, fly >= 1 ? -560 : -420], [-60, -420]], cape: 0 }),
          extra: () => (fly > 0 && fly < 1 ? flask(lerp(30, hx, fly), lerp(groundY(-40) - 210, hy, fly) - Math.sin(fly * Math.PI) * 90, fly * 360) : fly >= 1 ? flask(hx, hy, 10) : ''),
          cam: { x: c(90, 100), y: c(-170, -220), z: c(2.0, 1.7) } } };
      } },
    // 13 — close: "wait… are you trying to deep-fry me?"
    { id: 'S13', say: [['L13', 0.35]], tail: 1.0, sfx: [['sizzle', 1.3, 0.6]],
      f: (lt) => ({ st: { tod: 1.12, snow: 0.3, ele: { crouch: 1 }, cam: { x: 120, y: -260, z: 3.4 }, dim: 0.35, kingGlow: 0 },
        front: { eyes: lt < 0.3 ? 'round' : 'squint', eyesR: lt < 0.3 ? 'round' : 'angry', mouth: mouthOf('L13', lt - 0.35), snow: 0.6, armL: [-300, 560, [-40, 0]], armR: [190, 120, [90, 60]], heat: pulse(lt, 1.2, 2.6) * 0.5, tilt: Math.sin(lt * 3) * 3 },
        overlay: oilFlaskFront(lt) }) },
    // 14 — eating before bed: chewing rock-hard bread against the elephant
    { id: 'S14', say: [['L14', 0.6]], tail: 0.6, sfx: [['chew', 0.4, 0.5], ['chew', 1.6, 0.5], ['chew', 2.8, 0.5], ['chew', 4.0, 0.5], ['rumble', 5.3, 0.8]],
      f: (lt) => {
        const chew = Math.max(0, Math.sin(lt * 9)) * (lt % 1.2 < 0.7 ? 1 : 0);
        const [hx, hy] = rigToWorld(KING_SPOT, groundY(KING_SPOT), 1, 150, -1000 + 200, 0);
        const bread = `<g transform="translate(${f1(hx)} ${f1(hy + chew * 4)})"><ellipse rx="22" ry="12" fill="#c98a3a" stroke="${INK}" stroke-width="4"/><path d="M -12 -4 l 6 4 M 2 -6 l 6 4" stroke="#7a4a1a" stroke-width="3"/></g>`;
        return { st: { tod: 1.15, snow: 0.3, ele: { crouch: 1, eye: 'half', belly: Math.sin(lt * 20) * pulse(lt, 5.2, 6.0), trunk: [120, -60] },
          king: kp({ face: 1, hipDY: 200, feet: [[160, 0, 0], [120, 0, 0]], eyes: 'happy', hands: [[150, -800], [-60, -420]], mouthShape: chew > 0.5 ? ['###########', '###########', '.##.###.##.'] : undefined, cape: 0 }),
          extra: () => bread + crumbs(hx, hy, lt), kingGlow: 0.15,
          cam: { x: c(220, 230), y: c(-150, -200), z: c(2.8, 2.4) } } };
      } },
    // 15 — the elephant is starving: the trunk searches the snow and rocks; then its eye slides to the pumpkin
    { id: 'S15', say: [['L15', 0.5]], tail: 1.6, sfx: [['sniff', 0.6, 0.6], ['sniff', 2.2, 0.6], ['rumble', 3.6, 1], ['sniff', 5.0, 0.5], ['sting', 6.6, 0.6]],
      f: (lt, sh) => {
        const sn = lt < 6 ? [lerp(330, 470, 0.5 + 0.5 * Math.sin(lt * 0.9)), -30 + Math.sin(lt * 2.3) * 10] : [lerp(300, 200, prog(lt, 6, 7.5)), lerp(-30, -120, prog(lt, 6, 7.5))];
        const look = prog(lt, 6.3, 7.3);
        const ex = ELE_X - 250 + 34, ey = groundY(ELE_X) + 4 - 300 + 96;
        return { st: { tod: 1.18, snow: 0.3, ele: { crouch: 1, eye: look > 0.1 ? 'wide' : 'open', lookX: lerp(0, 3, look), belly: Math.sin(lt * 18) * pulse(lt, 3.5, 4.6), trunk: sn },
          king: kp({ face: 1, hipDY: 200, feet: [[160, 0, 0], [120, 0, 0]], eyes: 'happy', hands: [[150, -800], [-60, -420]], cape: 0 }),
          cam: (() => { const u = easeInOut(prog(lt, 5.8, sh.dur)); return { x: lerp(c(300, 280), ex, u), y: lerp(c(-160, -200), ey, u), z: Math.exp(lerp(Math.log(c(2.2, 1.9)), Math.log(c(6.5, 5.5)), u)) }; })() } };
      } },
    // 16 — close: the trunk sniffs his head. "No… no, no, no. I am NOT food!"
    { id: 'S16', say: [['L16', 0.9]], tail: 1.3, sfx: [['sniff', 0.2, 0.8], ['sniff', 0.7, 0.6], ['sniff', 3.3, 0.7]],
      f: (lt) => ({ st: { tod: 1.2, snow: 0.35, ele: { crouch: 1 }, cam: { x: 160, y: -260, z: 3.4 }, dim: 0.35 },
        front: { eyes: lt < 0.8 ? 'round' : 'wow', eyeDX: lerp(0, -30, prog(lt, 0.1, 0.5)), mouth: mouthOf('L16', lt - 0.9), snow: 0.5, tilt: -6 * prog(lt, 2.9, 3.4),
          armL: lt > 2.9 ? [-150, -80, [-120, 30]] : [-300, 560, [-40, 0]], armR: lt > 2.9 ? [150, -90, [120, 30]] : [300, 560, [40, 0]], handsFront: lt > 2.9 },
        overlay: trunkFront(lt) }) },
    // 17 — time passes: the fires sink, the stars wheel round
    { id: 'S17', dur: 3.6, sfx: [['wind_lo', 0, 0.6], ['pad', 0, 0.5]],
      f: (lt) => ({ st: { tod: lerp(1.25, 2, prog(lt, 0, 3.6)), snow: 0.15, fire: lerp(1, 0.4, prog(lt, 0, 3.6)), spin: lt * 40, ele: { crouch: 1, eye: 'closed', trunk: [120, -60] },
        king: kp({ face: 1, hipDY: 200, feet: [[160, 0, 0], [120, 0, 0]], eyes: 'blink', blink: 1, hands: [[150, -420], [-60, -420]], cape: 0 }),
        cam: { x: c(-200, -100), y: c(-420, -640), z: c(0.85, 0.66) }, white: 0, dim: 0.35 * (1 - prog(lt, 0, 0.6)) } }) },
    // 18 — 3 a.m. again, wide: the rock, the whole camp sits up; tribes rolled boulders on this army before
    { id: 'S18', say: [['L17', 1.7]], tail: 2.4, sfx: [['rock_whistle', 0.15, 0.7], ['crash', 0.6, 1], ['trumpet', 0.9, 0.7], ['clank', 1.2, 0.6], ['heartbeat', 6.8, 0.6]],
      f: (lt, sh) => {
        const u = easeInOut(prog(lt, 1.6, sh.dur));
        return { st: { tod: 2, snow: 0.2, fire: 0.4, rock: lt - 0.6, alert: prog(lt, 0.8, 1.6), shake: Math.max(0, 1 - Math.abs(lt - 0.65) * 3) * 0.6,
          crest: { show: 1, lit: 0, move: 1 },
          ele: { crouch: 1, eye: lt < 0.65 ? 'closed' : 'wide', ear: 1, trunk: lt > 0.7 ? [190, -720] : [120, -60] },
          king: kp(lt < 0.65 ? { face: 1, hipDY: 200, feet: [[160, 0, 0], [120, 0, 0]], hands: [[150, -420], [-60, -420]], eyes: 'blink', blink: 1, cape: 0 } : { face: 1, hipDY: 160, feet: [[160, 0, 0], [120, 0, 0]], hands: [[160, -560], [-60, -600]], eyes: 'wow', eyeDY: -26, eyeDX: -40, hop: pulse(lt, 0.65, 0.95) * 20, cape: 0 }),
          cam: { x: lerp(c(-250, -200), c(-1795, -2000), u), y: lerp(c(-300, -460), c(-1733, -1501), u), z: Math.exp(lerp(Math.log(c(1.0, 0.8)), Math.log(c(1.1, 0.95)), u)) } } };
      } },
    // 19 — on the crest a shape steps into the moonlight… an ibex. "…a goat."
    { id: 'S19', say: [['L18', 1.9]], tail: 1.2, sfx: [['bleat', 0.9, 0.9]],
      f: (lt) => ({ st: { tod: 2, snow: 0.15, fire: 0.4, alert: 1, rock: 9, crest: { show: 1, lit: prog(lt, 0.2, 0.9), move: 0.3, step: easeOutCubic(prog(lt, 0, 0.8)), bleat: pulse(lt, 0.85, 1.5) },
        ele: { crouch: 1 }, cam: { x: -1480 / 0.75, y: (CREST(-1480) - 70) / 0.75, z: c(2.6, 2.2) } } }) },
    // 20 — the whole camp flops back down; the king face-plants
    { id: 'S20', dur: 2.6, sfx: [['flop', 0.25, 0.9], ['snort', 0.5, 0.8], ['flop', 0.75, 0.6]],
      f: (lt) => {
        const fl = easeInCubic(prog(lt, 0.25, 0.75));
        return { st: { tod: 2, snow: 0.2, fire: 0.4, rock: 9, alert: 1 - fl, ele: { crouch: 1, eye: lt > 0.6 ? 'half' : 'open', trunk: lt > 0.4 && lt < 0.9 ? [260, -140] : [120, -60] },
          king: kp({ face: 1, rot: lerp(0, 80, easeInCubic(prog(lt, 0.4, 0.8))), dy: 0, hipDY: lerp(160, 120, fl), feet: [[160, 0, 0], [120, 0, 0]], hands: [[200, -300], [-60, -420]], eyes: lt > 0.8 ? 'tired' : 'wow', cape: 0 }),
          cam: { x: c(-120, -60), y: c(-200, -320), z: c(1.35, 1.1) } } };
      } },
    // 21 — dawn: Hannibal on the rock points down at Italy. "Down there is Italy…" and the army cheers
    { id: 'S21', say: [['L19', 3.6]], tail: 2.6, sfx: [['pad_up', 0, 0.8], ['wind_lo', 0, 0.4], ['cheer', 8.8, 0.9]],
      f: (lt, sh) => {
        const sun = prog(lt, 0, 3.0), L = 3.6 + d('L19');
        const u = easeInOut(prog(lt, 0, sh.dur));
        return { st: { tod: lerp(2, 3, easeInOut(sun)), snow: 0.08, wind: 0.4, fire: lerp(0.4, 0.1, sun), eleBackStand: true, crowd: prog(lt, 0.8, 2.4), cheer: prog(lt, L, L + 0.3),
          han: { t: lt, point: easeOutBack(prog(lt, 4.2, 5.0)), s: 1.05 },
          ele: { crouch: lerp(1, 0, prog(lt, 1, 3)), eye: 'open', trunk: lt > L ? [260, -560] : undefined },
          king: kp({ x: 1180, face: 1, eyes: lt > L ? 'happy' : 'round', hop: lt > L ? Math.abs(Math.sin((lt - L) * 7)) * 30 : 0, hands: lt > L ? [[60, -1300], [-40, -1300]] : undefined, cape: 0.2 }),
          cam: { x: lerp(c(1500, 1420), c(1700, 1560), u), y: lerp(c(-260, -330), c(-200, -280), u), z: lerp(c(0.95, 1.0), c(1.15, 1.15), u) } } };
      } },
    // 22 — close at dawn: "Yes!… Wait. What about the way down?"
    { id: 'S22', say: [['L20', 0.3]], tail: 0.5, sfx: [['cheer_tail', 0, 0.5], ['sting_low', 2.0, 0.6]],
      f: (lt) => {
        const down = prog(lt, 1.2, 1.7);
        return { st: { tod: 3, snow: 0.08, wind: 0.4, crowd: 1, eleBackStand: true, ele: { crouch: 0 }, cam: { x: 1500, y: -300, z: 3.0 }, dim: 0.2 },
          front: { eyes: down > 0.5 ? 'round' : 'happy', eyeDY: down * 26, mouth: mouthOf('L20', lt - 0.3), snow: 0.3,
            armL: [lerp(-260, -300, down), lerp(-200, 560, down), [-60, 0]], armR: [lerp(260, 300, down), lerp(-200, 560, down), [60, 0]] } };
      } },
    // 23 — tilt down the glassy way down; "the way down… was far worse." Fade to black
    { id: 'S23', say: [['L21', 1.3]], tail: 2.0, sfx: [['wind_hi', 0, 0.7], ['ice', 0.5, 0.6], ['end_hit', 1.25, 0.7]],
      f: (lt, sh) => {
        const u = easeInOut(prog(lt, 0, sh.dur - 0.8));
        return { st: { tod: 3, snow: 0.2, wind: 1.4, crowd: 0, eleBackStand: true, ele: { crouch: 0 },
          king: kp({ x: 1690, face: 1, eyes: 'round', eyeDY: 26, cape: 0.4, lean: 6 }),
          cam: { x: lerp(c(1700, 1700), c(3000, 2900), u), y: lerp(c(-150, -250), c(950, 900), u), z: lerp(c(1.7, 1.4), c(0.95, 0.8), u) }, dim: prog(lt, sh.dur - 1.3, sh.dur) } };
      } },
  ];
  // timings
  for (const sh of SHOTS) {
    if (!sh.dur) sh.dur = Math.max(...sh.say.map(([id, at]) => at + d(id))) + (sh.tail || 0.5);
    sh.dur = Math.round(sh.dur * FPS) / FPS;
    SHOT[sh.id] = sh;
  }
}

// insert shot: a boot in profile, frost melting, straw pushed in by gloved hands
function bootInsert(lt) {
  const sc = V ? 1.6 : 1.35, cx = W / 2, cy = V ? H * 0.5 : H * 0.55;
  const fill = prog(lt, 0.3, 5.5);
  let s = `<g transform="translate(${cx} ${cy}) scale(${sc})">`;
  s += `<path d="M -260 -40 L 60 -40 Q 90 30 220 50 Q 270 80 230 130 L -270 130 Z" fill="#17101a" stroke="#000" stroke-width="12" stroke-linejoin="round"/>`;
  s += `<rect x="-200" y="-10" width="110" height="34" rx="6" fill="none" stroke="#D4A017" stroke-width="9"/>`;
  s += `<path d="M -270 -40 L -270 -260 L 60 -260 L 60 -40" fill="#231a1f" stroke="#000" stroke-width="12"/>`; // the shaft
  // frost on the boot, fading as straw goes in
  for (let k = 0; k < 14; k++) s += `<circle cx="${-240 + rnd(k) * 440}" cy="${-30 + rnd(k + 4) * 150}" r="${4 + rnd(k + 8) * 7}" fill="#dff1ff" opacity="${f1((1 - fill) * 0.8)}"/>`;
  // straw sticking out of the top
  for (let k = 0; k < 26; k++) {
    const x = -250 + k * 12 + rnd(k) * 8, h = (20 + rnd(k + 3) * 70) * clamp(fill * 1.5 - rnd(k + 6) * 0.5);
    if (h <= 1) continue;
    s += `<path d="M ${x} -258 l ${f1((rnd(k + 9) - 0.5) * 30)} ${f1(-h)}" stroke="${k % 3 ? '#e4c46a' : '#c9a24a'}" stroke-width="6" stroke-linecap="round"/>`;
  }
  // hands pushing a fistful in, in a loop
  const push = Math.abs(Math.sin(lt * 2.4));
  for (const [hx, ph] of [[-170, 0], [-10, 1.3]]) {
    const y = -300 + Math.abs(Math.sin(lt * 2.4 + ph)) * 70;
    s += `<path d="M ${hx} ${y - 150} L ${hx} ${y}" stroke="#0a0608" stroke-width="84" stroke-linecap="round"/><path d="M ${hx} ${y - 150} L ${hx} ${y}" stroke="#231a1f" stroke-width="70" stroke-linecap="round"/>`;
    s += `<circle cx="${hx}" cy="${y}" r="46" fill="#2b2b2e" stroke="#0a0608" stroke-width="8"/><rect x="${hx + 4}" y="${y + 6}" width="18" height="16" rx="3" fill="#FF8C1A" stroke="#0a0608" stroke-width="3"/>`;
    s += `<path d="M ${hx - 30} ${y + 30} l -10 40 M ${hx} ${y + 34} l 0 44 M ${hx + 26} ${y + 30} l 12 40" stroke="#e4c46a" stroke-width="7" stroke-linecap="round"/>`;
  }
  void push;
  return s + '</g>';
}
function oilFlaskFront(lt) {
  const sc = V ? 1.25 : 1.05, x = 0.5 * W, y = (V ? 0.6 : 0.56) * H;
  const hx = 190, hy = 120;
  let s = `<g transform="translate(${f1(x + (hx - 40) * sc)} ${f1(y + (hy - 120) * sc)}) scale(${sc * 1.5}) rotate(-15)"><path d="M -10 -36 L 10 -36 L 12 -24 Q 30 -10 28 12 Q 24 30 0 32 Q -24 30 -28 12 Q -30 -10 -12 -24 Z" fill="#8a5a2a" stroke="#140c10" stroke-width="4"/><rect x="-8" y="-46" width="16" height="12" fill="#5a3a1a" stroke="#140c10" stroke-width="3"/></g>`;
  if (lt > 1.2) for (let k = 0; k < 6; k++) { // sizzle steam off his head
    const u = (lt * 0.9 + k / 6) % 1;
    s += `<path d="M ${f1(x + (-120 + k * 50) * sc)} ${f1(y - (190 + u * 140) * sc)} q 10 -16 0 -32 q -10 -16 0 -32" stroke="#ffffff" stroke-width="8" fill="none" stroke-linecap="round" opacity="${f1(0.6 * Math.sin(u * Math.PI) * pulse(lt, 1.2, 2.8))}"/>`;
  }
  return s;
}
function trunkFront(lt) {
  // the elephant's trunk comes in from the right edge and snuffles at his head
  const sc = V ? 1.25 : 1.05, x0 = W + 60, y0 = (V ? 0.25 : 0.12) * H;
  const reach = easeOutCubic(prog(lt, 0, 0.6)) * (1 - 0.3 * prog(lt, 2.9, 3.6));
  const hx = W / 2 + 180 * sc + Math.sin(lt * 6) * 14, hy = (V ? 0.6 : 0.56) * H - 120 * sc + Math.cos(lt * 5) * 10;
  const tx = lerp(x0 + 100, hx, reach), ty = lerp(y0, hy, reach);
  const tp = trunkPath(x0 + 200, y0 - 300, x0 - 80, y0 + 60, tx, ty, 160 * sc / 1.05, 64 * sc / 1.05);
  let s = `<path d="${tp.d}" fill="#8d8797" stroke="#140c10" stroke-width="10" stroke-linejoin="round" filter="url(#tintF)"/>`;
  for (let k = 3; k < 17; k += 2) s += `<path d="M ${f1(tp.L[k][0])} ${f1(tp.L[k][1])} L ${f1(lerp(tp.L[k][0], tp.R[k][0], 0.45))} ${f1(lerp(tp.L[k][1], tp.R[k][1], 0.45))}" stroke="#6a6574" stroke-width="5"/>`;
  s += `<ellipse cx="${f1(tx)}" cy="${f1(ty)}" rx="${34 * sc}" ry="${24 * sc}" fill="#6a6574" stroke="#140c10" stroke-width="8"/>`;
  s += `<ellipse cx="${f1(tx - 10)}" cy="${f1(ty)}" rx="${8 * sc}" ry="${6 * sc}" fill="#140c10"/><ellipse cx="${f1(tx + 12)}" cy="${f1(ty + 2)}" rx="${8 * sc}" ry="${6 * sc}" fill="#140c10"/>`;
  s += breath(tx - 20, ty + 10, lt * 2.2, -1, 0, 3);
  return s;
}
function crumbs(x, y, lt) {
  let s = '';
  for (let k = 0; k < 8; k++) {
    const u = ((lt * 0.8 + rnd(k)) % 1);
    s += `<rect x="${f1(x + (rnd(k + 3) - 0.5) * 40)}" y="${f1(y + 10 + u * 160)}" width="5" height="5" fill="#c98a3a" opacity="${f1(1 - u)}"/>`;
  }
  return s;
}

// ---------- frame ----------
const stage = () => document.getElementById('stage');
function lineAt(sh, lt) {
  for (const [id, at] of sh.say || []) {
    const L = LINES[id];
    if (!L || L.sub === false) continue;
    const a = prog(lt, at - 0.12, at + 0.05) * (1 - prog(lt, at + d(id) + 0.25, at + d(id) + 0.4));
    if (a > 0) return [L, a];
  }
  return [null, 0];
}
function renderFrame(id, lt, opts = {}) {
  const sh = SHOT[id];
  const r = sh.f(lt, sh);
  let defs = `<filter id="silF" color-interpolation-filters="sRGB"><feColorMatrix type="matrix" values="0 0 0 0 0.02 0 0 0 0 0.02 0 0 0 0 0.05 0 0 0 1 0"/></filter>` + KING_DEFS;
  let body = '';
  if (r.st) {
    const C = camp(r.st, lt + sh.t0);
    defs += C.defs; body += C.svg;
  }
  if (r.front) body += kingFront(r.front, lt);
  if (r.overlay) body += r.overlay;
  if (r.title) body += titleCard(r.title, lt);
  if (opts.titleTop) body += titleCard(clamp(prog(lt, 0.0, 0.25)) * (1 - prog(lt, opts.titleTop - 0.3, opts.titleTop)), lt, true);
  const [L, a] = lineAt(sh, lt);
  body += subtitle(L, a);
  stage().setAttribute('viewBox', `0 0 ${W} ${H}`);
  stage().setAttribute('width', W); stage().setAttribute('height', H);
  stage().innerHTML = `<defs>${defs}</defs>${body}`;
}

function init(lines, title) {
  LINES = Object.fromEntries(lines.map((l) => [l.id, l]));
  window.TITLE = title;
  buildShots();
  let t0 = 0;
  for (const sh of SHOTS) { sh.t0 = t0; t0 += sh.dur; }
  return SHOTS.map((s) => ({ id: s.id, dur: s.dur, say: s.say || [], sfx: s.sfx || [] }));
}
window.init = init;
window.renderFrame = renderFrame;
window.ASPECT_WH = [W, H];
