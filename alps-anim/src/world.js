// The summit camp, one world for the whole episode. Lighting follows `tod`, the time of day:
// 0 = dusk, 1 = night, 2 = 3 a.m., 3 = dawn (in between values blend).
// World units: the ground is near y = 0, up is negative; a standing man is ~175 tall.
// Layers have a parallax depth p (1 = the ground plane the camera tracks; < 1 = farther away).

const INK = '#140c10';

// ---------- palette by time of day ----------
const PAL_KEYS = {
  skyTop: ['#24255a', '#0a0f26', '#04061a', '#3a4c8e'],
  skyMid: ['#9c4f7c', '#1a2150', '#0c1033', '#e7a07f'],
  skyLow: ['#f4a66c', '#323a6e', '#1a1f45', '#ffe1a6'],
  farRock: ['#5b4e7d', '#2c3463', '#1d2350', '#7f7fb0'],
  farLit: ['#f6bf9e', '#7c8bc0', '#59659b', '#ffd8b4'],
  farShade: ['#a98bb4', '#56619a', '#3e4880', '#a9b0da'],
  midRock: ['#3f3459', '#1f2549', '#151a3a', '#55558a'],
  midSnow: ['#d9a9b9', '#5d6a9f', '#465184', '#e9d3d6'],
  cliff: ['#2d2440', '#161a35', '#0f1229', '#3c3b63'],
  cliffLine: ['#45375e', '#222849', '#191d3c', '#55557f'],
  snow: ['#e2c9d6', '#8592c4', '#66719f', '#f3e6ea'],
  snowShade: ['#b99ab8', '#5f6b9e', '#4a5483', '#c9bfd6'],
  snowDeep: ['#957aa0', '#454f80', '#353e6a', '#a49ac0'],
  rock: ['#5a4a5e', '#2f3352', '#252a45', '#6c6478'],
  haze: ['#f2a77a', '#3a4478', '#222a55', '#ffd9aa'],
  tint: ['#ffd6c0', '#7f8fd0', '#5a68a8', '#fff1df'], // multiplied over characters (light colour)
};
function pal(tod) {
  const i = clamp(Math.floor(tod), 0, 2), x = clamp(tod - i);
  const o = {};
  for (const k in PAL_KEYS) o[k] = mix(PAL_KEYS[k][i], PAL_KEYS[k][i + 1], x);
  o.night = clamp(tod <= 1 ? tod : tod <= 2 ? 1 : 3 - tod); // 0 day-ish .. 1 night
  o.stars = clamp((tod - 0.45) * 2) * clamp((3 - tod) * 1.6);
  return o;
}

// ---------- static geometry, built once ----------
function jagged(seed, x0, x1, step, base, hMin, hMax, sharp = 1) {
  const pts = [];
  let k = 0;
  for (let x = x0; x <= x1; x += step * (0.6 + rnd(seed + k * 3) * 0.8), k++) {
    const peak = k % 2 === 0;
    const h = peak ? lerp(hMin, hMax, Math.pow(rnd(seed + k * 7), sharp)) : lerp(hMin * 0.25, hMin * 0.8, rnd(seed + k * 11));
    pts.push([x, base - h]);
  }
  return pts;
}
const FAR = jagged(11, -7000, 7000, 520, -40, 520, 1350, 0.8);
const MID = jagged(29, -6000, 6000, 330, 0, 180, 560, 1.2);

function farLayer(P) {
  let s = '';
  // whole silhouette
  s += `<path d="M -7000 400 ${FAR.map((p) => `L ${f1(p[0])} ${f1(p[1])}`).join(' ')} L 7000 400 Z" fill="${P.farRock}"/>`;
  // each peak: lit left face, shaded right face, snow cap with a ragged lower edge
  for (let i = 1; i < FAR.length - 1; i++) {
    const [px, py] = FAR[i], [lx, ly] = FAR[i - 1], [rx, ry] = FAR[i + 1];
    if (py > ly || py > ry) continue;
    const cap = 0.42 + rnd(i * 5) * 0.2;
    const a = [lerp(px, lx, cap), lerp(py, ly, cap)], b = [lerp(px, rx, cap), lerp(py, ry, cap)];
    const mx = lerp(a[0], b[0], 0.5) + (rnd(i) - 0.5) * 60, my = Math.max(a[1], b[1]) + 30;
    let edge = '';
    for (let k = 1; k <= 5; k++) {
      const u = k / 6;
      edge += ` L ${f1(lerp(b[0], a[0], u))} ${f1(lerp(b[1], a[1], u) + (k % 2 ? 40 + rnd(i * 13 + k) * 50 : -10))}`;
    }
    s += `<path d="M ${f1(px)} ${f1(py)} L ${f1(b[0])} ${f1(b[1])}${edge} L ${f1(a[0])} ${f1(a[1])} Z" fill="${P.farShade}"/>`;
    s += `<path d="M ${f1(px)} ${f1(py)} L ${f1(mx)} ${f1(my)} L ${f1(lerp(a[0], mx, 0.4))} ${f1(lerp(a[1], my, 0.3) + 20)} L ${f1(a[0])} ${f1(a[1])} Z" fill="${P.farLit}"/>`;
    // ridge line catching light
    s += `<path d="M ${f1(lx)} ${f1(ly)} L ${f1(px)} ${f1(py)}" stroke="${P.farLit}" stroke-width="5" opacity="0.6" fill="none"/>`;
  }
  return s;
}

function midLayer(P) {
  let s = `<path d="M -6000 600 ${MID.map((p) => `L ${f1(p[0])} ${f1(p[1])}`).join(' ')} L 6000 600 Z" fill="${P.midRock}"/>`;
  for (let i = 1; i < MID.length - 1; i++) {
    const [px, py] = MID[i], [lx, ly] = MID[i - 1], [rx, ry] = MID[i + 1];
    if (py > ly || py > ry) continue;
    // snow patches clinging below the crest + couloirs
    const w = (rx - lx) * 0.18;
    s += `<path d="M ${f1(px)} ${f1(py)} Q ${f1(px - w)} ${f1(py + 60)} ${f1(px - w * 1.6)} ${f1(py + 130)} L ${f1(px - w * 0.6)} ${f1(py + 90)} L ${f1(px - w * 0.2)} ${f1(py + 170)} L ${f1(px + w * 0.3)} ${f1(py + 80)} Q ${f1(px + w * 0.8)} ${f1(py + 70)} ${f1(px + w * 1.3)} ${f1(py + 110)} Q ${f1(px + w * 0.6)} ${f1(py + 30)} ${f1(px)} ${f1(py)} Z" fill="${P.midSnow}"/>`;
    for (let k = 0; k < 3; k++) {
      const u = 0.25 + k * 0.22;
      s += `<path d="M ${f1(lerp(px, rx, u))} ${f1(lerp(py, ry, u))} l ${f1(-20 - rnd(i + k) * 30)} ${f1(120 + rnd(i * 3 + k) * 140)}" stroke="${P.midSnow}" stroke-width="${6 + k * 2}" opacity="0.45" stroke-linecap="round"/>`;
    }
  }
  return s;
}

// The cliff on the left of camp, its crest is where the shapes (and the goat) appear at 3 a.m.
const CLIFF = (() => {
  const pts = [[-4200, 200], [-4200, -1500]];
  for (let x = -4100, k = 0; x <= -1300; x += 140, k++) pts.push([x, -1380 + Math.sin(k * 1.3) * 60 - rnd(k + 40) * 90 + (x > -1700 ? (x + 1700) * 0.25 : 0)]);
  pts.push([-1180, -1050], [-1120, -700], [-1060, -520], [-980, -260], [-1000, 40], [-1100, 200]);
  return pts;
})();
const CREST = (x) => { // y of the cliff crest at x (cliff-layer units)
  for (let i = 3; i < CLIFF.length; i++) if (CLIFF[i][0] >= x) { const a = CLIFF[i - 1], b = CLIFF[i]; return lerp(a[1], b[1], (x - a[0]) / (b[0] - a[0])); }
  return -1300;
};
function cliffLayer(P, t) {
  let s = `<path d="M ${CLIFF.map((p) => `${f1(p[0])} ${f1(p[1])}`).join(' L ')} Z" fill="${P.cliff}"/>`;
  // strata and cracks
  for (let k = 0; k < 14; k++) {
    const y = -1250 + k * 95 + rnd(k) * 30;
    s += `<path d="M -4200 ${f1(y)} Q -2600 ${f1(y - 40 + rnd(k * 3) * 80)} -1150 ${f1(y + 60)}" stroke="${P.cliffLine}" stroke-width="${3 + (k % 3) * 2}" fill="none" opacity="0.8"/>`;
  }
  for (let k = 0; k < 9; k++) {
    const x = -3800 + k * 300 + rnd(k + 9) * 120;
    s += `<path d="M ${f1(x)} -1250 l ${f1(30 - rnd(k) * 60)} 260 l ${f1(-20 + rnd(k * 2) * 40)} 300 l 25 240" stroke="${INK}" stroke-width="5" fill="none" opacity="0.35"/>`;
  }
  // snow on ledges and the crest
  s += `<path d="M ${CLIFF.slice(2, -6).map((p) => `${f1(p[0])} ${f1(p[1] - 6)}`).join(' L ')} L -1300 ${f1(CREST(-1300) + 26)} ${CLIFF.slice(2, -6).reverse().map((p, i) => `L ${f1(p[0])} ${f1(p[1] + 22 + rnd(i) * 26)}`).join(' ')} Z" fill="${P.midSnow}" opacity="0.9"/>`;
  for (const [x, y, w] of [[-3300, -820, 260], [-2500, -560, 340], [-1700, -900, 200], [-1400, -380, 180], [-2950, -260, 300]]) {
    s += `<path d="M ${x} ${y} q ${w / 2} -22 ${w} 0 q -${w / 2} 30 -${w} 0 Z" fill="${P.midSnow}"/>`;
  }
  return s;
}

// ---------- the plateau ----------
const EDGE_X = 1750; // the plateau ends here; the icy way down starts
const groundY = (x) => (x < EDGE_X ? Math.sin(x / 310) * 10 + Math.sin(x / 93 + 1) * 4 : lerp(0, 1500, Math.pow((x - EDGE_X) / 1900, 1.15)));
const GROUND = (() => { const p = []; for (let x = -4200; x <= 4200; x += 30) p.push([x, groundY(x)]); return p; })();

function groundLayer(P, t) {
  let s = `<path d="M -4200 3000 ${GROUND.map((p) => `L ${p[0]} ${f1(p[1])}`).join(' ')} L 4200 3000 Z" fill="${P.snow}"/>`;
  // drifts: long soft shadows across the snow
  for (let k = 0; k < 26; k++) {
    const x = -4000 + k * 220 + rnd(k) * 120, w = 160 + rnd(k * 5) * 260, y = groundY(x) + 30 + rnd(k * 7) * 260;
    if (x > EDGE_X - 200) continue;
    s += `<path d="M ${f1(x)} ${f1(y)} q ${f1(w / 2)} -18 ${f1(w)} 4 q ${f1(-w / 2)} 10 ${f1(-w)} -4 Z" fill="${P.snowShade}" opacity="0.7"/>`;
  }
  // the way down: steep, glassy, with a beaten path that zig-zags
  s += `<path d="M ${EDGE_X} 0 ${GROUND.filter((p) => p[0] >= EDGE_X).map((p) => `L ${p[0]} ${f1(p[1])}`).join(' ')} L 4200 2100 Q 2900 900 ${EDGE_X} 260 Z" fill="${P.snowShade}" opacity="0.8"/>`;
  for (let k = 0; k < 7; k++) {
    const x = EDGE_X + 150 + k * 300, y = groundY(x);
    s += `<path d="M ${f1(x)} ${f1(y + 6)} L ${f1(x + 260)} ${f1(groundY(x + 260) + 6)}" stroke="#cfe6ff" stroke-width="10" opacity="${0.25 + 0.2 * (k % 2)}" stroke-linecap="round"/>`;
    s += `<path d="M ${f1(x + 40)} ${f1(y + 40)} l 170 ${f1(90 + k * 6)}" stroke="#ffffff" stroke-width="4" opacity="0.35"/>`;
  }
  // crevasses, rocks and ice glints on the way down, and a column of tiny men already zig-zagging down it
  for (let k = 0; k < 9; k++) {
    const x = EDGE_X + 260 + k * 230 + rnd(k + 70) * 80, y = groundY(x) + 60 + rnd(k + 71) * 200;
    s += `<path d="M ${f1(x)} ${f1(y)} l 40 12 l 30 -8 l 50 16 l 30 -4" stroke="#3a4a7a" stroke-width="${5 + (k % 3) * 2}" fill="none" stroke-linejoin="round"/>`;
    s += `<path d="M ${f1(x)} ${f1(y + 5)} l 40 12 l 30 -8 l 50 16" stroke="#e8f6ff" stroke-width="2" fill="none" opacity="0.7"/>`;
  }
  for (const [x, w, h] of [[2050, 90, 46], [2400, 130, 60], [2950, 70, 40], [3350, 150, 70], [3800, 100, 50]]) s += rock(x, groundY(x) + 40 + (x % 7) * 10, w, h, P);
  for (let k = 0; k < 14; k++) {
    const x = EDGE_X + 120 + rnd(k + 90) * 2200, y = groundY(x) + 30 + rnd(k + 91) * 300;
    s += `<path d="M ${f1(x - 14)} ${f1(y)} L ${f1(x + 14)} ${f1(y)} M ${f1(x)} ${f1(y - 14)} L ${f1(x)} ${f1(y + 14)}" stroke="#ffffff" stroke-width="3" opacity="${f1(0.4 + 0.4 * Math.sin(t * 3 + k))}"/>`;
  }
  const zig = [];
  for (let k = 0; k <= 8; k++) { const x = EDGE_X + 60 + k * 260; zig.push([x + (k % 2 ? 160 : -60), groundY(x) + 70]); }
  s += `<path d="M ${zig.map((p) => `${f1(p[0])} ${f1(p[1])}`).join(' L ')}" stroke="${P.snowDeep}" stroke-width="14" fill="none" stroke-linejoin="round" opacity="0.8"/>`;
  for (let k = 0; k < 34; k++) {
    const grp = Math.floor(k / 4), u = ((grp * 0.11 + (k % 4) * 0.008 + rnd(k) * 0.004) + t * 0.006) % 1;
    const seg = u * (zig.length - 1), i = Math.floor(seg), f = seg - i;
    const a = zig[i], b = zig[Math.min(zig.length - 1, i + 1)];
    const x = lerp(a[0], b[0], f), y = lerp(a[1], b[1], f), h = 12 + rnd(k + 5) * 5;
    s += `<path d="M ${f1(x)} ${f1(y - 3)} l ${f1(rnd(k) * 3)} ${f1(-h)}" stroke="#2a2230" stroke-width="7" stroke-linecap="round"/><circle cx="${f1(x + 1)}" cy="${f1(y - h - 6)}" r="4" fill="#2a2230"/>`;
    if (k % 4 === 3) s += `<ellipse cx="${f1(x - 8)}" cy="${f1(y - 10)}" rx="12" ry="8" fill="#5a4636"/>`; // a mule's pack
  }
  s += `<path d="M ${EDGE_X} 3 ${GROUND.filter((p) => p[0] >= EDGE_X).map((p) => `L ${p[0]} ${f1(p[1] + 3)}`).join(' ')}" stroke="#e8f6ff" stroke-width="8" fill="none" opacity="0.5"/>`;
  // rocks poking through
  for (const [x, w, h] of [[-3300, 120, 70], [-2100, 90, 50], [-1350, 160, 80], [-560, 70, 34], [980, 110, 52], [1550, 210, 120], [2150, 140, 70], [2700, 180, 90]]) s += rock(x, groundY(x) + 6, w, h, P);
  // footprints along the camp path
  for (let k = 0; k < 40; k++) {
    const x = -2600 + k * 95, y = groundY(x) + 34 + (k % 2) * 18;
    s += `<ellipse cx="${x}" cy="${f1(y)}" rx="16" ry="5" fill="${P.snowDeep}" opacity="0.6"/>`;
  }
  return s;
}

function rock(x, y, w, h, P) {
  return `<path d="M ${x - w / 2} ${y} L ${x - w * 0.42} ${y - h * 0.6} L ${x - w * 0.1} ${y - h} L ${x + w * 0.3} ${y - h * 0.85} L ${x + w / 2} ${y - h * 0.2} L ${x + w / 2} ${y} Z" fill="${P.rock}"/>
    <path d="M ${x - w * 0.42} ${y - h * 0.6} L ${x - w * 0.1} ${y - h} L ${x + w * 0.3} ${y - h * 0.85} L ${x + w * 0.05} ${y - h * 0.82} Z" fill="${P.snow}"/>
    <path d="M ${x + w * 0.3} ${y - h * 0.85} L ${x + w / 2} ${y - h * 0.2} L ${x + w / 2} ${y} L ${x + w * 0.15} ${y} Z" fill="#000" opacity="0.18"/>`;
}

// ---------- props ----------
function fire(x, y, t, size = 1, P = null, intensity = 1) {
  let s = `<g transform="translate(${x} ${y}) scale(${size})">`;
  // stones ring + logs
  for (let k = 0; k < 7; k++) {
    const a = (k / 7) * Math.PI;
    s += `<ellipse cx="${f1(Math.cos(a) * 52)}" cy="${f1(2 - Math.sin(a) * 6)}" rx="13" ry="9" fill="#3a3340" stroke="${INK}" stroke-width="3"/>`;
  }
  s += `<path d="M -38 -2 L 30 -18" stroke="#4a2c1c" stroke-width="13" stroke-linecap="round"/><path d="M -30 -16 L 40 0" stroke="#5c3622" stroke-width="12" stroke-linecap="round"/>`;
  s += `<path d="M -36 -2 L 30 -18" stroke="#ff7b2a" stroke-width="3" stroke-dasharray="6 9" opacity="${0.8 * intensity}"/>`;
  if (intensity > 0.02) {
    const fl = (k, w, h, col) => {
      const sw = Math.sin(t * 9 + k * 2) * 8, hh = h * (0.85 + 0.25 * Math.sin(t * 13 + k * 3)) * intensity;
      return `<path d="M ${-w + k * 6} -8 Q ${-w * 0.8 + sw} ${-hh * 0.5} ${sw * 1.4 + k * 4} ${-hh} Q ${w * 0.7 + sw} ${-hh * 0.45} ${w + k * 6} -8 Z" fill="${col}"/>`;
    };
    s += fl(-2, 30, 80, '#e2441d') + fl(1, 24, 64, '#ff8a1e') + fl(3, 15, 44, '#ffd23f') + fl(0, 8, 24, '#fff3b0');
    for (let k = 0; k < 6; k++) { // embers
      const u = (t * 0.7 + rnd(k)) % 1;
      s += `<circle cx="${f1(Math.sin(t * 2 + k) * 20 + (rnd(k * 3) - 0.5) * 50)}" cy="${f1(-30 - u * 170)}" r="${f1(2.5 * (1 - u) + 0.8)}" fill="#ffb347" opacity="${f1((1 - u) * intensity)}"/>`;
    }
  }
  // smoke drifting right
  for (let k = 0; k < 5; k++) {
    const u = (t * 0.12 + k / 5) % 1;
    s += `<circle cx="${f1(u * 160 + Math.sin(u * 6 + k) * 18)}" cy="${f1(-90 - u * 330)}" r="${f1(16 + u * 40)}" fill="#9aa0b8" opacity="${f1(0.16 * Math.sin(u * Math.PI))}"/>`;
  }
  return s + '</g>';
}
// light pool from a fire (screen-blended), drawn after the characters
function fireGlow(x, y, r, a, t) {
  const fl = 1 + Math.sin(t * 11) * 0.03 + Math.sin(t * 7.3) * 0.04;
  return `<ellipse cx="${x}" cy="${y - r * 0.25}" rx="${f1(r * fl)}" ry="${f1(r * 0.7 * fl)}" fill="url(#fireGlow)" opacity="${f1(a)}" style="mix-blend-mode:screen"/>`;
}

function spear(x, y, lean = 0, len = 260) {
  return `<g transform="translate(${x} ${y}) rotate(${lean})"><path d="M 0 0 L 0 ${-len}" stroke="#5a3b22" stroke-width="7"/><path d="M 0 ${-len - 40} L 9 ${-len + 2} L -9 ${-len + 2} Z" fill="#b9b2a5" stroke="${INK}" stroke-width="3"/></g>`;
}
function shield(x, y, r = 46, col = '#8a3b22') {
  return `<g transform="translate(${x} ${y})"><ellipse rx="${r * 0.55}" ry="${r}" fill="${col}" stroke="${INK}" stroke-width="5"/><ellipse rx="${r * 0.2}" ry="${r * 0.32}" fill="#c9a24a" stroke="${INK}" stroke-width="3"/></g>`;
}
function pack(x, y, s = 1) {
  return `<g transform="translate(${x} ${y}) scale(${s})"><path d="M -40 0 Q -46 -48 -10 -56 Q 34 -60 42 -20 L 40 0 Z" fill="#7b5a3a" stroke="${INK}" stroke-width="5"/><path d="M -30 -40 Q 0 -30 34 -40" stroke="#5a3f27" stroke-width="5" fill="none"/><ellipse cx="0" cy="-56" rx="30" ry="9" fill="#e9e4ef"/></g>`;
}
function amphora(x, y) {
  return `<g transform="translate(${x} ${y})"><path d="M -6 -78 L 6 -78 L 8 -66 Q 26 -56 24 -28 Q 20 -8 0 0 Q -20 -8 -24 -28 Q -26 -56 -8 -66 Z" fill="#b5653a" stroke="${INK}" stroke-width="4"/><path d="M -8 -66 Q -22 -70 -20 -56 M 8 -66 Q 22 -70 20 -56" stroke="${INK}" stroke-width="4" fill="none"/></g>`;
}
// a standard: pole with the sign of Tanit-like disc and crescent, cloth flapping
function standard(x, y, t) {
  const fl = Math.sin(t * 5) * 10;
  return `<g transform="translate(${x} ${y})"><path d="M 0 0 L 0 -330" stroke="#4a3220" stroke-width="9"/>
    <path d="M 0 -300 L ${70 + fl} ${-292 + fl * 0.3} L ${64 + fl * 1.3} -220 L 0 -230 Z" fill="#7a1f3d" stroke="${INK}" stroke-width="4"/>
    <circle cx="0" cy="-352" r="16" fill="#d4a017" stroke="${INK}" stroke-width="4"/><path d="M -22 -376 Q 0 -350 22 -376" stroke="#d4a017" stroke-width="7" fill="none"/></g>`;
}
function hide(x, y, w = 160) {
  return `<path d="M ${x - w / 2} ${y} Q ${x - w / 2 - 10} ${y - 10} ${x - w * 0.35} ${y - 14} L ${x + w * 0.4} ${y - 14} Q ${x + w / 2 + 12} ${y - 8} ${x + w / 2} ${y} Z" fill="#8a6a4c" stroke="${INK}" stroke-width="4"/><path d="M ${x - w * 0.3} ${y - 8} L ${x + w * 0.3} ${y - 8}" stroke="#a88661" stroke-width="3" stroke-dasharray="7 6"/>`;
}

// cold breath puff, period ~3.4 s
function breath(x, y, t, dir = 1, phase = 0, scale = 1) {
  const u = ((t + phase) / 3.4) % 1;
  if (u > 0.45) return '';
  const v = u / 0.45;
  let s = '';
  for (let k = 0; k < 3; k++) {
    const w = clamp(v * 1.3 - k * 0.15);
    if (w <= 0) continue;
    s += `<circle cx="${f1(x + dir * (14 + w * 46 + k * 10) * scale)}" cy="${f1(y - w * 18 * scale - k * 4)}" r="${f1((6 + w * 14 - k * 2) * scale)}" fill="#eef3ff" opacity="${f1(0.55 * (1 - v))}"/>`;
  }
  return s;
}

// ---------- people ----------
const SKIN = ['#c58c63', '#8d5a3b', '#e0b08a', '#6b4329', '#b07850'];
const CLOAK = ['#6b3b2a', '#4a5a3a', '#7a6a4a', '#5a3a5a', '#3a4a5a', '#6e5236'];

// soldier in profile. pose: sit | lie | stand | crouch. o: {face, seed, t, alert (0..1 head up), spear, look}
function soldier(x, y, pose, o = {}) {
  const face = o.face || 1, sd = o.seed || 0, t = o.t || 0;
  const skin = SKIN[sd % SKIN.length], cloak = CLOAK[(sd * 3 + 1) % CLOAK.length];
  const helm = sd % 3 === 0, beard = sd % 2 === 0, hood = !helm && sd % 4 === 1;
  const br = Math.sin(t * 1.8 + sd) * 2; // breathing
  const al = o.alert || 0;
  let s = '', hx = 0, hy = 0;
  if (pose === 'lie') {
    s += `<path d="M -92 0 Q -96 -40 -40 -44 Q 30 ${-50 - br} 78 -34 Q 98 -20 92 0 Z" fill="${cloak}" stroke="${INK}" stroke-width="5"/>`;
    s += `<path d="M -50 -38 Q 0 -30 60 -36" stroke="#000" stroke-width="3" opacity="0.25" fill="none"/>`;
    hx = 96; hy = -26 - al * 40;
  } else if (pose === 'sit' || pose === 'crouch') {
    const lift = pose === 'crouch' ? 18 : 0;
    s += `<path d="M -54 0 Q -66 -60 -36 ${-104 - lift + br} Q 0 ${-124 - lift + br} 26 ${-100 - lift + br} Q 56 -60 60 0 Z" fill="${cloak}" stroke="${INK}" stroke-width="5"/>`;
    s += `<path d="M 34 -6 Q 70 -16 74 -40 L 40 -44 Z" fill="${mix(cloak, '#000000', 0.25)}" stroke="${INK}" stroke-width="4"/>`; // knees
    s += `<path d="M -30 -80 Q -10 -60 -26 -20" stroke="#000" stroke-width="3" opacity="0.22" fill="none"/>`;
    hx = 10 + al * 6; hy = -120 - lift + br - al * 12;
  } else {
    s += `<path d="M -20 0 L -16 -70 M 16 0 L 14 -70" stroke="#3a2a22" stroke-width="16" stroke-linecap="round"/>`;
    s += `<path d="M -34 -60 Q -40 -130 -20 -150 Q 10 -160 30 -146 Q 42 -120 36 -60 Z" fill="${cloak}" stroke="${INK}" stroke-width="5"/>`;
    hx = 4; hy = -168;
  }
  // head
  let h = `<circle cx="${hx}" cy="${hy}" r="23" fill="${skin}" stroke="${INK}" stroke-width="5"/>`;
  h += `<path d="M ${hx + 20} ${hy - 2} l 9 8 l -8 3" fill="${skin}" stroke="${INK}" stroke-width="4" stroke-linejoin="round"/>`; // nose
  h += `<circle cx="${hx + 10 + (o.look || 0) * 3}" cy="${hy - 5 - al * 2}" r="${al > 0.5 ? 4 : 3}" fill="${INK}"/>`;
  if (beard) h += `<path d="M ${hx - 4} ${hy + 6} Q ${hx + 10} ${hy + 30} ${hx + 24} ${hy + 8}" fill="${mix(skin, '#1a0f08', 0.75)}" stroke="${INK}" stroke-width="3"/>`;
  if (helm) h += `<path d="M ${hx - 26} ${hy - 4} Q ${hx - 24} ${hy - 34} ${hx} ${hy - 34} Q ${hx + 24} ${hy - 32} ${hx + 26} ${hy - 6} Z" fill="#b8893a" stroke="${INK}" stroke-width="4"/><path d="M ${hx} ${hy - 34} l -4 -14 l 8 0 Z" fill="#b8893a" stroke="${INK}" stroke-width="3"/>`;
  else if (hood) h += `<path d="M ${hx - 30} ${hy + 18} Q ${hx - 34} ${hy - 30} ${hx} ${hy - 32} Q ${hx + 24} ${hy - 30} ${hx + 22} ${hy - 12} L ${hx - 6} ${hy - 8} Z" fill="${mix(cloak, '#000000', 0.15)}" stroke="${INK}" stroke-width="4"/>`;
  else h += `<path d="M ${hx - 24} ${hy - 2} Q ${hx - 20} ${hy - 30} ${hx + 8} ${hy - 26} Q ${hx + 20} ${hy - 22} ${hx + 18} ${hy - 12} Q ${hx} ${hy - 18} ${hx - 24} ${hy - 2} Z" fill="#2a1a12"/>`;
  s += h;
  if (o.spear) s += spear(30, 0, 6, 250);
  s += breath(hx + 26, hy + 6, t, 1, sd * 0.7, 0.9);
  return `<g transform="translate(${x} ${y}) scale(${face * (o.s || 1)} ${o.s || 1})">${s}</g>`;
}

// the veteran: big old Iberian in a white tunic with purple bands. o: {face, t, mouth, hand:[x,y] (local), look, blink}
function veteran(x, y, o = {}) {
  const face = o.face || 1, t = o.t || 0, m = clamp(o.mouth || 0);
  const br = Math.sin(t * 1.6) * 2;
  let s = '';
  s += `<path d="M -26 0 L -22 -80 M 22 0 L 18 -80" stroke="#3b2a1f" stroke-width="22" stroke-linecap="round"/>`;
  s += `<path d="M -44 -6 L -6 -6 M 0 -6 L 42 -6" stroke="#20140e" stroke-width="14" stroke-linecap="round"/>`; // boots wrapped
  s += `<path d="M -40 -28 L -8 -28 M 4 -28 L 36 -28" stroke="#a6845a" stroke-width="7" stroke-dasharray="4 5"/>`;
  // cloak behind
  s += `<path d="M -36 -190 Q -92 -120 -84 -40 Q -60 -30 -40 -60 Z" fill="#5a3a24" stroke="${INK}" stroke-width="5"/>`;
  // tunic body (barrel)
  s += `<path d="M -50 -70 Q -64 -170 -30 ${-200 + br} Q 20 ${-214 + br} 46 ${-188 + br} Q 70 -140 56 -70 Z" fill="#e8e0cc" stroke="${INK}" stroke-width="6"/>`;
  s += `<path d="M -50 -84 Q 0 -74 56 -84" stroke="#6b2a5e" stroke-width="12" fill="none"/><path d="M 30 ${-200 + br} L 40 -80" stroke="#6b2a5e" stroke-width="10"/>`;
  s += `<path d="M -54 -110 Q 0 -96 60 -112" stroke="#4a3020" stroke-width="10" fill="none"/>`; // belt
  s += `<rect x="-6" y="-116" width="16" height="14" fill="#c9a24a" stroke="${INK}" stroke-width="3"/>`;
  // head: bald, big grey beard, scar
  const hx = 22, hy = -232 + br;
  s += `<circle cx="${hx}" cy="${hy}" r="34" fill="#b07850" stroke="${INK}" stroke-width="6"/>`;
  s += `<path d="M ${hx - 30} ${hy - 6} Q ${hx - 34} ${hy + 6} ${hx - 26} ${hy + 14}" stroke="#d9d4cc" stroke-width="9" fill="none" stroke-linecap="round"/>`; // grey hair side
  s += `<path d="M ${hx + 30} ${hy - 4} l 14 12 l -12 5" fill="#b07850" stroke="${INK}" stroke-width="5" stroke-linejoin="round"/>`;
  s += `<path d="M ${hx + 6} ${hy - 22} l 14 18" stroke="#7a3b2a" stroke-width="4"/>`; // scar
  const bl = (o.blink || 0) > 0.5;
  s += bl ? `<path d="M ${hx + 10} ${hy - 8} l 12 0" stroke="${INK}" stroke-width="4"/>` : `<circle cx="${hx + 16 + (o.look || 0) * 3}" cy="${hy - 8}" r="4.5" fill="${INK}"/>`;
  s += `<path d="M ${hx + 4} ${hy - 18} l 20 -4" stroke="#d9d4cc" stroke-width="7" stroke-linecap="round"/>`; // brow
  // beard with a mouth opening that follows the voice
  s += `<path d="M ${hx - 22} ${hy + 4} Q ${hx - 20} ${hy + 64} ${hx + 18} ${hy + 72} Q ${hx + 46} ${hy + 50} ${hx + 40} ${hy + 10} Q ${hx + 20} ${hy + 20} ${hx - 22} ${hy + 4} Z" fill="#d9d4cc" stroke="${INK}" stroke-width="5"/>`;
  s += `<ellipse cx="${hx + 26}" cy="${hy + 24 + m * 4}" rx="${7 + m * 3}" ry="${1.5 + m * 10}" fill="#3a1010" stroke="${INK}" stroke-width="3"/>`;
  s += `<path d="M ${hx + 14} ${hy + 16} Q ${hx + 30} ${hy + 10} ${hx + 42} ${hy + 18}" stroke="#bdb6ab" stroke-width="7" fill="none" stroke-linecap="round"/>`; // moustache
  // near arm to the hand target
  const [hxT, hyT] = o.hand || [40, -100];
  const sx = 10, sy = -180 + br;
  const [ex, ey] = ik2(sx, sy, hxT, hyT, 70, 70, -1);
  s += `<path d="M ${sx} ${sy} L ${f1(ex)} ${f1(ey)} L ${hxT} ${hyT}" stroke="${INK}" stroke-width="34" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`;
  s += `<path d="M ${sx} ${sy} L ${f1(ex)} ${f1(ey)} L ${hxT} ${hyT}" stroke="#b07850" stroke-width="22" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`;
  s += `<path d="M ${sx - 12} ${sy - 6} Q ${sx + 6} ${sy + 30} ${sx + 18} ${sy - 4}" fill="#e8e0cc" stroke="${INK}" stroke-width="4"/>`;
  if (o.holding) s += `<g transform="translate(${hxT} ${hyT})">${o.holding}</g>`;
  s += breath(hx + 44, hy + 20, t, 1, 0.4, 1.1);
  return `<g transform="translate(${x} ${y}) scale(${face * (o.s || 1)} ${o.s || 1})">${s}</g>`;
}

// Hannibal, seen from behind on a rock: cloak, broad shoulders, one arm pointing. o: {t, point (0..1), wind}
function hannibal(x, y, o = {}) {
  const t = o.t || 0, pt = clamp(o.point || 0), w = o.wind ?? 1;
  const fl = Math.sin(t * 4) * 14 * w, fl2 = Math.sin(t * 4 - 1) * 20 * w;
  let s = '';
  s += `<path d="M -22 0 L -18 -90 M 22 0 L 18 -90" stroke="#1d1418" stroke-width="22" stroke-linecap="round"/>`;
  // cloak streaming to the right
  s += `<path d="M -52 -200 Q -70 -110 -60 -40 Q ${10 + fl} ${-20 + fl2 * 0.3} ${90 + fl2} ${-50 + fl} Q ${120 + fl2} ${-130 + fl} ${54} -206 Z" fill="#6d1730" stroke="${INK}" stroke-width="6"/>`;
  s += `<path d="M -40 -190 Q -20 -120 -10 -40" stroke="#4d0f22" stroke-width="6" fill="none"/>`;
  s += `<path d="M -48 -200 Q 0 -224 50 -204 L 46 -170 Q 0 -186 -46 -170 Z" fill="#c9a24a" stroke="${INK}" stroke-width="5"/>`; // bronze shoulder
  // arm: from right shoulder, rising to point ahead (into the picture, up-left)
  const ax = lerp(40, -150, pt), ay = lerp(-110, -300, pt);
  s += `<path d="M 40 -196 Q ${lerp(70, -40, pt)} ${lerp(-150, -260, pt)} ${ax} ${ay}" stroke="${INK}" stroke-width="34" fill="none" stroke-linecap="round"/>`;
  s += `<path d="M 40 -196 Q ${lerp(70, -40, pt)} ${lerp(-150, -260, pt)} ${ax} ${ay}" stroke="#2a1e22" stroke-width="22" fill="none" stroke-linecap="round"/>`;
  // head: back of head, short dark curls
  s += `<circle cx="0" cy="-236" r="30" fill="#7a4a30" stroke="${INK}" stroke-width="6"/>`;
  s += `<path d="M -30 -240 Q -28 -272 0 -270 Q 30 -272 30 -238 Q 20 -250 10 -244 Q 0 -256 -10 -244 Q -20 -252 -30 -240 Z" fill="#1d1210"/>`;
  return `<g transform="translate(${x} ${y}) scale(${o.s || 1})">${s}</g>`;
}


// Hannibal in profile, facing +x (towards Italy): bronze cuirass, dark red cloak streaming back, arm pointing down the valley.
// o: {t, point (0..1), s}
function hannibalSide(x, y, o = {}) {
  const t = o.t || 0, pt = clamp(o.point || 0);
  const fl = Math.sin(t * 4) * 16, fl2 = Math.sin(t * 4 - 1) * 24;
  let s = '';
  s += `<path d="M -62 -210 Q -120 -150 ${-170 + fl2} ${-70 + fl} Q ${-120 + fl} -30 -40 -40 Z" fill="#6d1730" stroke="${INK}" stroke-width="6" stroke-linejoin="round"/>`;
  s += `<path d="M -12 0 L -8 -96 M 18 0 L 16 -96" stroke="#2a1d16" stroke-width="22" stroke-linecap="round"/>`;
  s += `<path d="M -26 -6 L 4 -6 M 6 -6 L 40 -6" stroke="#1a110c" stroke-width="14" stroke-linecap="round"/>`;
  s += `<path d="M -34 -96 L 40 -96 L 46 -70 L -38 -70 Z" fill="#8a2a2a" stroke="${INK}" stroke-width="5"/>`; // red skirt
  for (let k = 0; k < 6; k++) s += `<path d="M ${-30 + k * 13} -96 l 0 26" stroke="#c9a24a" stroke-width="4"/>`;
  s += `<path d="M -36 -96 Q -46 -170 -26 -206 Q 10 -222 36 -204 Q 56 -160 44 -96 Z" fill="#c9a24a" stroke="${INK}" stroke-width="6"/>`; // cuirass
  s += `<path d="M -20 -190 Q 6 -176 30 -190 M -24 -150 Q 6 -138 38 -150" stroke="#8a6a20" stroke-width="5" fill="none"/>`;
  // head in profile: short dark beard, curls
  const hx = 8, hy = -238;
  s += `<circle cx="${hx}" cy="${hy}" r="28" fill="#9a6a48" stroke="${INK}" stroke-width="6"/>`;
  s += `<path d="M ${hx + 24} ${hy - 4} l 13 10 l -11 5" fill="#9a6a48" stroke="${INK}" stroke-width="5" stroke-linejoin="round"/>`;
  s += `<path d="M ${hx - 28} ${hy - 4} Q ${hx - 30} ${hy - 36} ${hx} ${hy - 32} Q ${hx + 26} ${hy - 30} ${hx + 26} ${hy - 14} Q ${hx + 4} ${hy - 22} ${hx - 6} ${hy - 4} Z" fill="#1d1210" stroke="${INK}" stroke-width="3"/>`;
  s += `<path d="M ${hx - 8} ${hy + 6} Q ${hx + 4} ${hy + 40} ${hx + 30} ${hy + 14}" fill="#1d1210" stroke="${INK}" stroke-width="4"/>`;
  s += `<circle cx="${hx + 14}" cy="${hy - 8}" r="4" fill="${INK}"/>`;
  // arm: from the shoulder, swinging up to point forward and down
  const sx = 14, sy = -196;
  const hxT = lerp(30, 150, pt), hyT = lerp(-110, -200, pt);
  const [ex, ey] = ik2(sx, sy, hxT, hyT, 70, 70, pt > 0.5 ? 1 : -1);
  s += `<path d="M ${sx} ${sy} L ${f1(ex)} ${f1(ey)} L ${f1(hxT)} ${f1(hyT)}" stroke="${INK}" stroke-width="30" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`;
  s += `<path d="M ${sx} ${sy} L ${f1(ex)} ${f1(ey)} L ${f1(hxT)} ${f1(hyT)}" stroke="#9a6a48" stroke-width="18" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`;
  s += `<path d="M ${f1(hxT)} ${f1(hyT)} l ${f1(lerp(10, 30, pt))} ${f1(lerp(6, 8, pt))}" stroke="${INK}" stroke-width="10" stroke-linecap="round"/>`;
  s += `<path d="M ${sx - 18} ${sy - 4} Q ${sx} ${sy - 22} ${sx + 22} ${sy - 2} L ${sx + 14} ${sy + 18} Z" fill="#c9a24a" stroke="${INK}" stroke-width="4"/>`;
  return `<g transform="translate(${x} ${y}) scale(${o.s || 1})">${s}</g>`;
}

// Alpine ibex in profile, facing left. o: {t, s, head (0 down .. 1 up), bleat}
function ibex(x, y, o = {}) {
  const hd = o.head ?? 1, bl = o.bleat || 0;
  let s = '';
  s += `<path d="M -40 0 L -36 -44 M -26 0 L -24 -44 M 34 0 L 30 -44 M 46 0 L 42 -44" stroke="#4a3a2c" stroke-width="7" stroke-linecap="round"/>`;
  s += `<ellipse cx="4" cy="-62" rx="56" ry="28" fill="#7a5e44" stroke="${INK}" stroke-width="5"/>`;
  s += `<path d="M 54 -72 q 14 -6 12 8" stroke="${INK}" stroke-width="5" fill="#7a5e44"/>`;
  const hy = lerp(-50, -96, hd);
  s += `<path d="M -36 -72 L -58 ${hy + 6}" stroke="#7a5e44" stroke-width="24" stroke-linecap="round"/>`;
  s += `<g transform="translate(-62 ${hy})">
    <path d="M 0 -4 Q 30 -70 70 -40 Q 50 -56 18 -24" fill="none" stroke="#3a2c20" stroke-width="14" stroke-linecap="round"/>
    <path d="M 4 -10 Q 34 -66 66 -42" fill="none" stroke="#5a4632" stroke-width="5" stroke-dasharray="3 7"/>
    <ellipse cx="-6" cy="4" rx="24" ry="14" fill="#7a5e44" stroke="${INK}" stroke-width="5" transform="rotate(${-20 + bl * 10})"/>
    <path d="M -10 14 q -2 16 6 22" stroke="#3a2c20" stroke-width="5" fill="none"/>
    <circle cx="-4" cy="-2" r="3" fill="${INK}"/>
    ${bl > 0.1 ? `<ellipse cx="-26" cy="10" rx="5" ry="${3 + bl * 5}" fill="#2a0e0e"/>` : ''}
  </g>`;
  return `<g transform="translate(${x} ${y}) scale(${o.s || 1})">${s}</g>`;
}

// ---------- the elephant ----------
// side view facing +x when face = 1. o: {t, face, crouch (0 stand .. 1 lying), trunk:[x,y] tip target (local), ear, eye: open|half|closed|look, lookX, belly}
function trunkPath(x0, y0, cx, cy, x1, y1, w0, w1) {
  const n = 18, L = [], R = [];
  for (let i = 0; i <= n; i++) {
    const u = i / n, a = (1 - u) * (1 - u), b = 2 * (1 - u) * u, c = u * u;
    const px = a * x0 + b * cx + c * x1, py = a * y0 + b * cy + c * y1;
    const dx = 2 * (1 - u) * (cx - x0) + 2 * u * (x1 - cx), dy = 2 * (1 - u) * (cy - y0) + 2 * u * (y1 - cy);
    const d = Math.hypot(dx, dy) || 1, nx = -dy / d, ny = dx / d, w = lerp(w0, w1, u) / 2;
    L.push([px + nx * w, py + ny * w]); R.push([px - nx * w, py - ny * w]);
  }
  return { d: `M ${L.map((p) => `${f1(p[0])} ${f1(p[1])}`).join(' L ')} L ${R.reverse().map((p) => `${f1(p[0])} ${f1(p[1])}`).join(' L ')} Z`, L, R: R.reverse() };
}
function elephant(x, y, o = {}) {
  const t = o.t || 0, face = o.face || 1, cr = clamp(o.crouch || 0);
  const skin = o.skin || '#8d8797', dark = mix(skin, '#000000', 0.25), light = mix(skin, '#ffffff', 0.18);
  const br = Math.sin(t * 1.2) * 3;
  const by = lerp(0, 120, cr); // body drops when lying
  let s = '';
  // far legs
  const leg = (lx, col, far) => {
    const top = -190 + by, h = lerp(190, 70, cr);
    return `<path d="M ${lx - 34} ${top} L ${lx - 32} ${top + h} Q ${lx} ${top + h + 8} ${lx + 34} ${top + h} L ${lx + 34} ${top} Z" fill="${col}" stroke="${INK}" stroke-width="6"/>` +
      `<path d="M ${lx - 26} ${top + h - 4} l 10 0 M ${lx - 6} ${top + h - 2} l 10 0 M ${lx + 14} ${top + h - 4} l 10 0" stroke="#d8d2c6" stroke-width="5"/>`;
  };
  if (cr < 0.95) s += leg(-120, dark) + leg(150, dark);
  // tail
  s += `<path d="M -236 ${-230 + by} Q -262 ${-170 + by + Math.sin(t * 2) * 8} -250 ${-120 + by}" stroke="${INK}" stroke-width="8" fill="none"/>`;
  // body
  s += `<path d="M -240 ${-180 + by} Q -250 ${-330 + by + br} -80 ${-360 + by + br} Q 120 ${-372 + by + br} 210 ${-300 + by} Q 250 ${-200 + by} 200 ${-140 + by} Q 0 ${-100 + by + (o.belly || 0) * 6} -200 ${-130 + by} Q -246 ${-150 + by} -240 ${-180 + by} Z" fill="${skin}" stroke="${INK}" stroke-width="7"/>`;
  s += `<path d="M -170 ${-150 + by} Q 0 ${-120 + by} 170 ${-160 + by}" stroke="${dark}" stroke-width="6" fill="none" opacity="0.6"/>`;
  s += `<path d="M -120 ${-330 + by} Q 0 ${-350 + by} 120 ${-334 + by}" stroke="${light}" stroke-width="10" fill="none" opacity="0.6"/>`;
  // wrinkles
  for (let k = 0; k < 6; k++) s += `<path d="M ${-200 + k * 18} ${-250 + by} q 6 30 0 60" stroke="${dark}" stroke-width="3" fill="none" opacity="0.5"/>`;
  // saddle cloth: deep red with gold border and fringe
  s += `<path d="M -150 ${-352 + by + br} Q 0 ${-372 + by + br} 130 ${-350 + by + br} L 120 ${-210 + by} Q 0 ${-196 + by} -140 ${-214 + by} Z" fill="#7a1f3d" stroke="${INK}" stroke-width="6"/>`;
  s += `<path d="M -132 ${-226 + by} Q 0 ${-210 + by} 110 ${-222 + by}" stroke="#d4a017" stroke-width="9" fill="none"/>`;
  for (let k = 0; k < 13; k++) s += `<path d="M ${-128 + k * 19} ${-218 + by + Math.sin(k) * 2} l 0 16" stroke="#d4a017" stroke-width="5"/>`;
  s += `<circle cx="-10" cy="${-290 + by + br}" r="22" fill="#d4a017" stroke="${INK}" stroke-width="5"/><path d="M -24 ${-302 + by + br} Q -10 ${-284 + by + br} 4 ${-302 + by + br}" stroke="#7a1f3d" stroke-width="5" fill="none"/>`;
  // a dusting of snow on the back
  s += `<path d="M -170 ${-344 + by + br} Q -80 ${-378 + by + br} 20 ${-370 + by + br} Q -40 ${-356 + by + br} -170 ${-338 + by + br} Z" fill="#f3f1ff" opacity="0.85"/>`;
  // near legs
  if (cr < 0.95) s += leg(-80, skin) + leg(190, skin);
  else s += `<path d="M -150 ${by - 6} Q -60 ${by - 30} 40 ${by - 8}" stroke="${INK}" stroke-width="6" fill="${skin}"/>`;
  // head
  const hx = 250, hy = -300 + by * 0.8;
  const ear = (o.ear ?? 0) * 18 + Math.sin(t * 1.7) * 6;
  s += `<path d="M ${hx - 70} ${hy - 80} Q ${hx - 150 - ear} ${hy - 40} ${hx - 140 - ear} ${hy + 60} Q ${hx - 110 - ear} ${hy + 140} ${hx - 40} ${hy + 90} Q ${hx - 20} ${hy} ${hx - 70} ${hy - 80} Z" fill="${dark}" stroke="${INK}" stroke-width="7"/>`;
  s += `<path d="M ${hx - 80} ${hy - 50} Q ${hx - 125 - ear} ${hy - 10} ${hx - 116 - ear} ${hy + 60}" stroke="#a796a8" stroke-width="5" fill="none" opacity="0.6"/>`;
  s += `<path d="M ${hx - 60} ${hy - 90} Q ${hx + 40} ${hy - 130} ${hx + 90} ${hy - 40} Q ${hx + 100} ${hy + 30} ${hx + 60} ${hy + 60} L ${hx - 10} ${hy + 70} Q ${hx - 60} ${hy} ${hx - 60} ${hy - 90} Z" fill="${skin}" stroke="${INK}" stroke-width="7"/>`;
  // trunk from the face down to the tip target
  const [tx, ty] = o.trunk || [hx + 110, hy + 250 - by * 0.6];
  const tp = trunkPath(hx + 70, hy + 30, hx + 150, hy + 120, tx, ty, 78, 30);
  s += `<path d="${tp.d}" fill="${skin}" stroke="${INK}" stroke-width="7" stroke-linejoin="round"/>`;
  for (let k = 3; k < 17; k += 2) s += `<path d="M ${f1(tp.L[k][0])} ${f1(tp.L[k][1])} L ${f1(lerp(tp.L[k][0], tp.R[k][0], 0.45))} ${f1(lerp(tp.L[k][1], tp.R[k][1], 0.45))}" stroke="${dark}" stroke-width="3"/>`;
  s += `<ellipse cx="${tx}" cy="${ty}" rx="17" ry="12" fill="${dark}" stroke="${INK}" stroke-width="5"/>`;
  // tusk
  s += `<path d="M ${hx + 56} ${hy + 50} Q ${hx + 110} ${hy + 100} ${hx + 150} ${hy + 70} Q ${hx + 110} ${hy + 84} ${hx + 70} ${hy + 34} Z" fill="#f3ead6" stroke="${INK}" stroke-width="5"/>`;
  // eye
  const ex = hx + 34 + (o.lookX || 0) * 4, ey = hy - 24, eye = o.eye || 'open';
  if (eye === 'closed') s += `<path d="M ${ex - 16} ${ey} Q ${ex} ${ey + 8} ${ex + 16} ${ey}" stroke="${INK}" stroke-width="6" fill="none"/>`;
  else {
    const hh = eye === 'half' ? 6 : eye === 'wide' ? 16 : 12;
    s += `<ellipse cx="${hx + 34}" cy="${ey}" rx="16" ry="${hh}" fill="#f6f0e4" stroke="${INK}" stroke-width="5"/>`;
    s += `<circle cx="${f1(ex + 3)}" cy="${ey + 1}" r="${Math.min(7, hh - 2)}" fill="#2a1a10"/><circle cx="${f1(ex + 5)}" cy="${ey - 2}" r="2.5" fill="#fff"/>`;
    if (eye === 'half') s += `<path d="M ${hx + 16} ${ey - 4} L ${hx + 52} ${ey - 4}" stroke="${skin}" stroke-width="8"/><path d="M ${hx + 16} ${ey - 2} L ${hx + 52} ${ey - 2}" stroke="${INK}" stroke-width="5"/>`;
  }
  s += `<path d="M ${hx + 16} ${ey - 26} q 18 -8 36 0" stroke="${dark}" stroke-width="5" fill="none"/>`;
  // steamy breath from the trunk tip
  s += breath(tx + 6, ty + 10, t, 1, 1.3, 1.5);
  return { svg: `<g transform="translate(${x} ${y}) scale(${face * (o.s || 1)} ${o.s || 1})">${s}</g>`, tip: [x + tx * face * (o.s || 1), y + ty * (o.s || 1)], head: [x + hx * face * (o.s || 1), y + hy * (o.s || 1)] };
}

// ---------- king extras ----------
// snow cap that sits on the pumpkin head (front view head frame, head centre 0,0)
function snowCap(a) {
  if (a <= 0) return '';
  return `<g opacity="${f1(clamp(a))}"><path d="M -150 -150 Q -140 -184 -96 -178 Q -60 -196 -20 -176 L 20 -176 Q 70 -200 110 -178 Q 156 -186 160 -150 Q 120 -140 80 -152 Q 40 -138 0 -150 Q -50 -136 -90 -150 Q -120 -138 -150 -150 Z" fill="#f7f8ff" stroke="#14101a" stroke-width="6"/>
    <circle cx="-196" cy="10" r="10" fill="#f7f8ff"/><circle cx="188" cy="40" r="8" fill="#f7f8ff"/></g>`;
}
