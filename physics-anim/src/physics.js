// Physics explainer: vectors, forces, equilibrium and motion, acted out by the Pumpkin Head King.
// Deterministic: renderFrame(t) draws the frame at time t (seconds). All motion is computed from the
// physics shown on screen (g = 10 m/s^2, friction 20 N throughout), so numbers and movement agree.

const W = 1920, H = 1080, FPS = 30;
const CREDIT = ''; // e.g. 'จัดทำโดย ชื่อ-นามสกุล ม.4/1 เลขที่ 1' -> shown on the title card

// ---------- helpers (also used by the shared character files) ----------
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const prog = (t, a, b) => clamp((t - a) / (b - a));
const easeOutCubic = (x) => 1 - Math.pow(1 - x, 3);
const easeInCubic = (x) => x * x * x;
const easeInOut = (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
const easeOutBack = (x) => { const c1 = 1.9, c3 = c1 + 1; return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2); };
const TAU = Math.PI * 2;
const lerp = (a, b, x) => a + (b - a) * x;
const f1 = (x) => (Math.abs(x) < 0.05 ? 0 : x).toFixed(1);

const stage = document.getElementById('stage');

// ---------- drawing kit ----------
const BASE_DEFS = `<defs>${DEFS.replace(/<\/?defs>/g, '')}${KING_DEFS}
  <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8ecae6"/><stop offset="1" stop-color="#e0f4ff"/></linearGradient>
  <linearGradient id="night" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1b1035"/><stop offset="1" stop-color="#4a1d5c"/></linearGradient>
  <pattern id="wood" width="40" height="40" patternUnits="userSpaceOnUse"><rect width="40" height="40" fill="#c8894b"/><path d="M0 13 H40 M0 27 H40" stroke="#a86d36" stroke-width="3"/></pattern>
</defs>`;

function arrow(x1, y1, x2, y2, color, label = '', lp = 'mid', opts = {}) {
  const dx = x2 - x1, dy = y2 - y1, len = Math.hypot(dx, dy);
  if (len < 2) return '';
  const ux = dx / len, uy = dy / len, hl = Math.min(34, len * 0.45), hw = 20;
  const bx = x2 - ux * hl, by = y2 - uy * hl;
  const dash = opts.dashed ? 'stroke-dasharray="16 12"' : '';
  let s = `<g opacity="${opts.op ?? 1}">`;
  s += `<line x1="${x1}" y1="${y1}" x2="${bx}" y2="${by}" stroke="#1d0d00" stroke-width="15" stroke-linecap="round" ${dash}/>`;
  s += `<line x1="${x1}" y1="${y1}" x2="${bx}" y2="${by}" stroke="${color}" stroke-width="9" stroke-linecap="round" ${dash}/>`;
  s += `<path d="M ${x2} ${y2} L ${bx - uy * hw} ${by + ux * hw} L ${bx + uy * hw} ${by - ux * hw} Z" fill="${color}" stroke="#1d0d00" stroke-width="4" stroke-linejoin="round"/>`;
  if (label) {
    let lx = (x1 + x2) / 2, ly = (y1 + y2) / 2;
    if (lp === 'end') { lx = x2 + ux * 30; ly = y2 + uy * 30; }
    const off = opts.off || [0, -26];
    s += `<text class="lbl" x="${lx + off[0]}" y="${ly + off[1]}" font-size="${opts.size || 40}" fill="${color}" stroke-width="9" text-anchor="middle" dominant-baseline="middle">${label}</text>`;
  }
  return s + '</g>';
}

function txt(x, y, size, text, fill = '#fff', anchor = 'middle', extra = '') {
  return `<text class="cap" x="${x}" y="${y}" font-size="${size}" fill="${fill}" stroke-width="${size * 0.18}" text-anchor="${anchor}" ${extra}>${text}</text>`;
}

// Text panel: lines fade/slide in at their time. items: [{at, html, cls}]
function panel(t, x, y, w, h, items) {
  let inner = '';
  for (const it of items) {
    const p = prog(t, it.at, it.at + 0.4);
    if (p <= 0) continue;
    inner += `<div class="ln ${it.cls || ''}" style="opacity:${p.toFixed(3)};transform:translateX(${((1 - easeOutCubic(p)) * 30).toFixed(1)}px)">${it.html}</div>`;
  }
  return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="28" fill="#fffdf6" opacity="0.94" stroke="#2b1d3d" stroke-width="5"/>
    <foreignObject x="${x + 34}" y="${y + 26}" width="${w - 68}" height="${h - 40}"><div xmlns="http://www.w3.org/1999/xhtml" class="panel">${inner}</div></foreignObject>`;
}

function sceneTitle(t, text, num) {
  const p = easeOutBack(prog(t, 0.1, 0.5));
  return `<g transform="translate(60 50) scale(${p})"><rect x="0" y="0" width="${text.length * 21 + 150}" height="76" rx="38" fill="#6a1b9a" stroke="#1d0d00" stroke-width="5"/>
    <circle cx="38" cy="38" r="26" fill="#FFE45C" stroke="#1d0d00" stroke-width="4"/>${txt(38, 52, 38, num, '#1d0d00')}
    <text x="80" y="52" font-size="40" fill="#fff">${text}</text></g>`;
}

// the king standing with his feet (cloak bottom) at (x, groundY); sc = size
function kingAt(x, groundY, sc, o) {
  return `<g transform="translate(${x} ${groundY - 980 * sc}) scale(${sc})">${king(o)}</g>`;
}

function crate(x, y, size, label = '10 kg') {
  const h = size / 2;
  return `<g transform="translate(${x} ${y})"><rect x="${-h}" y="${-h}" width="${size}" height="${size}" rx="8" fill="url(#wood)" stroke="#4a2c12" stroke-width="7"/>
    <path d="M ${-h} ${-h} L ${h} ${h} M ${h} ${-h} L ${-h} ${h}" stroke="#8a5a2b" stroke-width="9" opacity="0.7"/>
    <rect x="${-h + 10}" y="${-18}" width="${size - 20}" height="38" rx="8" fill="#fff8e1" stroke="#4a2c12" stroke-width="3"/>
    ${txt(0, 12, 30, label, '#4a2c12', 'middle', 'stroke="none"')}</g>`;
}

function pumpkin(x, y, r) {
  return `<g transform="translate(${x} ${y})"><ellipse rx="${r}" ry="${r * 0.82}" fill="#F7892A" stroke="#1d0d00" stroke-width="4"/>
    <path d="M 0 ${-r * 0.8} Q ${-r * 0.45} 0 0 ${r * 0.8} M 0 ${-r * 0.8} Q ${r * 0.45} 0 0 ${r * 0.8}" fill="none" stroke="#C94A06" stroke-width="3"/>
    <rect x="-4" y="${-r * 0.8 - 12}" width="8" height="14" fill="#6B8E23" stroke="#1d0d00" stroke-width="2"/></g>`;
}

// cart: x = centre, wheels touch groundY; dist (m) spins the wheels
function cart(x, groundY, dist, pxPerM) {
  const r = 34, wy = groundY - r, ang = ((dist * pxPerM) / r) * (180 / Math.PI);
  let s = `<g>`;
  for (const [px, py, pr] of [[-70, -150, 34], [-10, -160, 38], [50, -150, 34], [-40, -205, 30], [25, -205, 30]]) s += pumpkin(x + px, groundY + py, pr);
  s += `<path d="M ${x - 130} ${groundY - 130} L ${x + 120} ${groundY - 130} L ${x + 105} ${groundY - 62} L ${x - 115} ${groundY - 62} Z" fill="url(#wood)" stroke="#4a2c12" stroke-width="7" stroke-linejoin="round"/>`;
  s += txt(x, groundY - 84, 30, '10 kg', '#fff8e1', 'middle', 'stroke-width="6"');
  for (const wx of [x - 75, x + 70]) {
    s += `<g transform="translate(${wx} ${wy}) rotate(${ang})"><circle r="${r}" fill="#3b2a20" stroke="#1d0d00" stroke-width="5"/><circle r="${r - 12}" fill="#8d6e63"/>
      <path d="M ${-r + 8} 0 H ${r - 8} M 0 ${-r + 8} V ${r - 8}" stroke="#3b2a20" stroke-width="6"/></g>`;
  }
  return s + `<path d="M ${x - 130} ${groundY - 120} L ${x - 175} ${groundY - 185}" stroke="#4a2c12" stroke-width="12" stroke-linecap="round"/></g>`;
}

// side-view world: sky, hills and a ground strip with metre ticks that scroll with the camera
function sideWorld(camX, pxPerM, groundY = 880, showTicks = true) {
  let s = `<rect width="${W}" height="${H}" fill="url(#sky)"/>`;
  // far castle hills (parallax 0.2)
  const px = -((camX * 0.2) % 1600);
  for (let k = -1; k < 3; k++) {
    const ox = px + k * 1600;
    s += `<path d="M ${ox} ${groundY} Q ${ox + 300} ${groundY - 220} ${ox + 650} ${groundY - 120} T ${ox + 1600} ${groundY - 90} V ${groundY} Z" fill="#a7c957" opacity="0.7"/>`;
    s += `<g transform="translate(${ox + 1150} ${groundY - 330})" fill="#6c5b7b" opacity="0.55"><rect x="0" y="40" width="160" height="200"/><rect x="-30" y="0" width="60" height="240"/><rect x="130" y="0" width="60" height="240"/><path d="M -30 0 L 0 -50 L 30 0 Z M 130 0 L 160 -50 L 190 0 Z"/></g>`;
  }
  s += `<rect x="0" y="${groundY}" width="${W}" height="${H - groundY}" fill="#7f5539"/><rect x="0" y="${groundY}" width="${W}" height="18" fill="#6a994e"/>`;
  if (showTicks) {
    const m0 = Math.floor(camX / pxPerM) - 1, m1 = Math.ceil((camX + W) / pxPerM) + 1;
    for (let m = m0; m <= m1; m++) {
      if (m < 0) continue;
      const sx = m * pxPerM - camX, big = m % 5 === 0;
      s += `<line x1="${sx}" y1="${groundY + 18}" x2="${sx}" y2="${groundY + (big ? 58 : 38)}" stroke="#fff3e0" stroke-width="${big ? 5 : 3}"/>`;
      if (big) s += `<text x="${sx}" y="${groundY + 100}" font-size="34" fill="#fff3e0" text-anchor="middle">${m} m</text>`;
    }
  }
  return s;
}

// top-view grid world; (ox, oy) = screen position of world origin; pxPerM; camera offset in px
function gridWorld(camX, camY, cell) {
  let s = `<rect width="${W}" height="${H}" fill="#e9f5db"/>`;
  const sx = -(((camX % cell) + cell) % cell), sy = -(((camY % cell) + cell) % cell);
  for (let x = sx; x < W; x += cell) s += `<line x1="${x}" y1="0" x2="${x}" y2="${H}" stroke="#b5d99c" stroke-width="3"/>`;
  for (let y = sy; y < H; y += cell) s += `<line x1="0" y1="${y}" x2="${W}" y2="${y}" stroke="#b5d99c" stroke-width="3"/>`;
  return s;
}

function compass(x, y) {
  return `<g transform="translate(${x} ${y})"><circle r="70" fill="#fff" stroke="#2b1d3d" stroke-width="5" opacity="0.9"/>
    <path d="M 0 -58 L 14 0 L 0 58 L -14 0 Z" fill="#c1121f" stroke="#2b1d3d" stroke-width="3"/><path d="M 0 0 L 14 0 L 0 58 L -14 0 Z" fill="#fff"/>
    <path d="M -58 0 L 0 -12 L 58 0 L 0 12 Z" fill="#457b9d" opacity="0.7"/>
    ${txt(0, -82, 34, 'N', '#c1121f')}${txt(96, 12, 34, 'E', '#457b9d')}</g>`;
}

function angleArc(cx, cy, r, a0, a1, label, color = '#6a1b9a') {
  // angles in degrees, 0 = east, positive = counter-clockwise (screen y up)
  const p = (a) => [cx + r * Math.cos((a * Math.PI) / 180), cy - r * Math.sin((a * Math.PI) / 180)];
  const [x0, y0] = p(a0), [x1, y1] = p(a1), [lx, ly] = [cx + (r + 46) * Math.cos(((a0 + a1) / 2) * Math.PI / 180), cy - (r + 46) * Math.sin(((a0 + a1) / 2) * Math.PI / 180)];
  return `<path d="M ${x0} ${y0} A ${r} ${r} 0 0 0 ${x1} ${y1}" fill="none" stroke="${color}" stroke-width="6"/>` +
    `<text class="lbl" x="${lx}" y="${ly + 12}" font-size="36" fill="${color}" stroke-width="8" text-anchor="middle">${label}</text>`;
}

// live graph: fn(tau) -> value; drawn from 0 to tauNow
function graph(x, y, w, h, tMax, vMax, fn, tauNow, opts = {}) {
  const gx = (tt) => x + 70 + (tt / tMax) * (w - 100), gy = (v) => y + h - 60 - (v / vMax) * (h - 110);
  let s = `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="22" fill="#fffdf6" opacity="0.95" stroke="#2b1d3d" stroke-width="5"/>`;
  s += `<text x="${x + w / 2}" y="${y + 40}" font-size="32" fill="#2b1d3d" text-anchor="middle">${opts.title || 'กราฟ v–t'}</text>`;
  for (let v = 0; v <= vMax; v += opts.vStep || 2) {
    s += `<line x1="${gx(0)}" y1="${gy(v)}" x2="${gx(tMax)}" y2="${gy(v)}" stroke="#e0d7c6" stroke-width="2"/>`;
    s += `<text x="${gx(0) - 12}" y="${gy(v) + 9}" font-size="24" fill="#5c5470" font-weight="500" text-anchor="end">${v}</text>`;
  }
  for (let tt = 0; tt <= tMax; tt++) s += `<text x="${gx(tt)}" y="${gy(0) + 32}" font-size="24" fill="#5c5470" font-weight="500" text-anchor="middle">${tt}</text>`;
  s += `<line x1="${gx(0)}" y1="${gy(0)}" x2="${gx(tMax) + 10}" y2="${gy(0)}" stroke="#2b1d3d" stroke-width="4"/><line x1="${gx(0)}" y1="${gy(0)}" x2="${gx(0)}" y2="${gy(vMax) - 10}" stroke="#2b1d3d" stroke-width="4"/>`;
  s += `<text x="${gx(tMax) + 4}" y="${gy(0) - 12}" font-size="26" fill="#2b1d3d" text-anchor="end">t (s)</text>`;
  s += `<text x="${gx(0) + 10}" y="${gy(vMax) + 4}" font-size="26" fill="#2b1d3d">${opts.yLabel || 'v (m/s)'}</text>`;
  if (tauNow > 0) {
    let pts = [];
    for (let tt = 0; tt <= tauNow + 1e-9; tt += 0.05) pts.push(`${gx(tt).toFixed(1)},${gy(fn(tt)).toFixed(1)}`);
    pts.push(`${gx(tauNow).toFixed(1)},${gy(fn(tauNow)).toFixed(1)}`);
    s += `<polyline points="${pts.join(' ')}" fill="none" stroke="#e63946" stroke-width="7" stroke-linejoin="round" stroke-linecap="round"/>`;
    s += `<circle cx="${gx(tauNow)}" cy="${gy(fn(tauNow))}" r="10" fill="#e63946" stroke="#2b1d3d" stroke-width="3"/>`;
  }
  return s + (opts.extra ? opts.extra(gx, gy) : '');
}

function readout(x, y, rows, w = 330) {
  const h = 30 + rows.length * 52;
  let s = `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="20" fill="#2b1d3d" opacity="0.88"/>`;
  rows.forEach(([k, v, c], i) => {
    s += `<text x="${x + 26}" y="${y + 58 + i * 52}" font-size="36" fill="#cdb4db">${k}</text>`;
    s += `<text x="${x + w - 26}" y="${y + 58 + i * 52}" font-size="38" fill="${c || '#fff'}" text-anchor="end">${v}</text>`;
  });
  return s;
}

// ================= SCENES =================

// 0. title
function sTitle(t) {
  let s = `<rect width="${W}" height="${H}" fill="url(#night)"/>`;
  s += `<circle cx="1640" cy="190" r="110" fill="#fff4d6" opacity="0.9"/>`;
  for (let i = 0; i < 40; i++) s += `<circle cx="${(i * 397) % W}" cy="${(i * 211) % 520}" r="${2 + (i % 3)}" fill="#fff" opacity="${0.4 + 0.4 * Math.sin(t * 3 + i)}"/>`;
  s += `<rect x="0" y="900" width="${W}" height="180" fill="#2d1b3d"/>`;
  [[180, 905, 44], [300, 915, 34], [1560, 905, 46], [1700, 915, 36]].forEach(([x, y, r]) => (s += pumpkin(x, y, r)));
  const p = easeOutBack(prog(t, 0.2, 0.8));
  s += kingAt(470, 905, 0.42, { t, eyes: 'happy', mouth: 0, armR: [330, -60 + Math.sin(t * TAU * 1.5) * 40, [90, 20]], armL: [-285, 580, [-50, 0]] }).replace('<g transform="translate(', `<g opacity="${clamp(p)}" transform="translate(`);
  s += `<g transform="translate(1150 380) scale(${p})">`;
  s += txt(0, -60, 64, 'ราชาหัวฟักทองกับภารกิจขนฟักทอง', '#FFE45C');
  s += txt(0, 60, 92, 'เวกเตอร์ แรง สมดุล', '#fff') + txt(0, 170, 92, 'และการเคลื่อนที่', '#fff') + '</g>';
  if (CREDIT) s += `<text x="1150" y="760" font-size="40" fill="#e0d4f0" text-anchor="middle" opacity="${prog(t, 1, 1.5)}">${CREDIT}</text>`;
  return s;
}

// 1. scalar vs vector: walk 3 m east then 4 m north
function sVector(t) {
  const cell = 130, O = [330, 880];
  let s = gridWorld(0, 0, cell);
  const e = easeInOut(prog(t, 0.8, 4.2)) * 3, n = easeInOut(prog(t, 4.8, 8.6)) * 4;
  const kx = O[0] + e * cell, ky = O[1] - n * cell;
  const walked = e + n;
  // path walked
  s += `<path d="M ${O[0]} ${O[1]} L ${O[0] + e * cell} ${O[1]}${n > 0 ? ` L ${kx} ${ky}` : ''}" fill="none" stroke="#9d4edd" stroke-width="10" stroke-dasharray="22 14" stroke-linecap="round"/>`;
  s += `<circle cx="${O[0]}" cy="${O[1]}" r="16" fill="#2b1d3d"/>` + txt(O[0] - 40, O[1] + 60, 38, 'จุดเริ่ม', '#2b1d3d', 'middle', 'stroke="#fff" stroke-width="8"');
  if (t > 4.2) s += `<text class="lbl" x="${O[0] + 1.5 * cell}" y="${O[1] + 52}" font-size="42" fill="#9d4edd" stroke-width="9" text-anchor="middle">3 m</text>`;
  if (t > 8.6) s += `<text class="lbl" x="${O[0] + 3 * cell + 70}" y="${O[1] - 2 * cell}" font-size="42" fill="#9d4edd" stroke-width="9" text-anchor="middle">4 m</text>`;
  // displacement vector
  const d = easeOutCubic(prog(t, 9.6, 10.6));
  if (d > 0) {
    s += arrow(O[0], O[1], O[0] + 3 * cell * d, O[1] - 4 * cell * d, '#2a9d8f', d > 0.9 ? '5 m' : '', 'mid', { off: [-50, -10], size: 46 });
    if (t > 13.5) s += angleArc(O[0], O[1], 110, 0, 53.13, 'θ');
  }
  const bob = walked > 0 && walked < 7 && (t < 4.2 || (t > 4.8 && t < 8.6)) ? Math.abs(Math.sin(t * TAU * 2.2)) * -10 : 0;
  s += kingAt(kx, ky + 30 + bob, 0.16, { t, eyes: 'happy', mouth: 0, tilt: bob ? Math.sin(t * TAU * 2.2) * 5 : 0 });
  s += compass(1070, 170);
  s += readout(700, 880 - 110, [['ระยะทางที่เดิน', `${f1(walked)} m`, '#FFE45C']], 470);
  s += sceneTitle(t, 'ปริมาณสเกลาร์ vs ปริมาณเวกเตอร์', '1');
  s += panel(t, 1200, 170, 680, 860, [
    { at: 0.6, html: 'ราชาเดินไปทาง<b>ตะวันออก 3 m</b>' },
    { at: 4.8, html: 'แล้วเลี้ยวไปทาง<b>เหนือ 4 m</b>' },
    { at: 8.8, html: '<b>ระยะทาง</b> = 3 + 4 = <b>7 m</b><br>→ <b>สเกลาร์</b>: มีแค่ขนาด' },
    { at: 10.6, html: '<b>การกระจัด</b> = √(3² + 4²) = <b>5 m</b><br>→ <b>เวกเตอร์</b>: มีขนาด<b>และทิศทาง</b>', cls: 'eq' },
    { at: 13.6, html: 'ทิศ: tan θ = 4/3 → <b>θ ≈ 53°</b><br>วัดจากทิศตะวันออกไปทางเหนือ' },
  ]);
  return s;
}

// 2. adding force vectors: 30 N east + 40 N north = 50 N
function sAdd(t) {
  const K = 6; // px per newton
  const m = 10, Fx = 30, Fy = 40, F = 50, a = F / m;
  const tau = clamp(t - 12.5, 0, 4.5); // motion time
  const sM = 0.5 * a * tau * tau, v = a * tau; // metres along the resultant
  const pxPerM = 26;
  const camX = sM * 0.6 * pxPerM, camY = -sM * 0.8 * pxPerM;
  const C = [560, 700];
  let s = gridWorld(camX, camY, 110);
  // ropes + characters (they travel with the crate, so they stay put on screen)
  const kX = C[0] + 360, sY = C[1] - 430;
  const pull = Math.sin(t * TAU * 1.2) * 4;
  if (t > 0.4) {
    s += `<line x1="${C[0] + 80}" y1="${C[1]}" x2="${kX - 70}" y2="${C[1] - 20}" stroke="#8d6e63" stroke-width="8"/>`;
    s += kingAt(kX + pull, C[1] + 115, 0.17, { t, eyes: 'angry', mouth: 0, armL: [-420, 260, [-60, -40]], armR: [285, 580, [50, 0]], tilt: 8 });
  }
  const sp = easeOutBack(prog(t, 2.4, 2.9));
  if (sp > 0) {
    s += `<line x1="${C[0]}" y1="${C[1] - 80}" x2="${C[0]}" y2="${sY + 110}" stroke="#8d6e63" stroke-width="8"/>`;
    s += `<g transform="translate(${C[0]} ${sY + pull}) scale(${0.42 * sp})">${sun({ t, mood: 'hot', mouth: 0, heat: 0.2, look: [0, 1], rayWave: 2 })}</g>`;
  }
  s += crate(C[0], C[1], 150);
  // force vectors from the crate centre
  const a1 = easeOutCubic(prog(t, 1.0, 1.6)), a2 = easeOutCubic(prog(t, 3.0, 3.6));
  if (a1 > 0) s += arrow(C[0], C[1], C[0] + Fx * K * a1, C[1], '#f77f00', a1 > 0.9 ? '30 N' : '', 'mid', { off: [0, 46] });
  if (a2 > 0) s += arrow(C[0], C[1], C[0], C[1] - Fy * K * a2, '#e9c46a', a2 > 0.9 ? '40 N' : '', 'mid', { off: [-70, 0] });
  // tip-to-tail: slide a copy of the 40 N vector to the tip of the 30 N vector
  const tt = easeInOut(prog(t, 5.6, 6.8));
  if (tt > 0) s += arrow(C[0] + Fx * K * tt, C[1], C[0] + Fx * K * tt, C[1] - Fy * K, '#e9c46a', '', 'mid', { dashed: true, op: 0.85 });
  const r = easeOutCubic(prog(t, 7.6, 8.6));
  if (r > 0) {
    s += arrow(C[0], C[1], C[0] + Fx * K * r, C[1] - Fy * K * r, '#2a9d8f', r > 0.9 ? 'ΣF = 50 N' : '', 'end', { off: [30, -24], size: 44 });
    if (t > 9.6) s += angleArc(C[0], C[1], 95, 0, 53.13, '53°');
  }
  if (tau > 0) s += readout(60, 860, [['a', `${f1(a)} m/s²`, '#FFE45C'], ['v', `${f1(v)} m/s`]]);
  s += compass(1070, 170);
  s += sceneTitle(t, 'การรวมเวกเตอร์ของแรง', '2');
  s += panel(t, 1200, 170, 680, 860, [
    { at: 1.0, html: 'ราชาดึงไปทาง<b>ตะวันออก 30 N</b>' },
    { at: 3.0, html: 'พระอาทิตย์ดึงไปทาง<b>เหนือ 40 N</b>' },
    { at: 5.6, html: 'รวมแบบ<b>หางต่อหัว</b>: ยกเวกเตอร์ 40 N<br>มาต่อที่หัวของ 30 N' },
    { at: 8.6, html: '<b>แรงลัพธ์ ΣF</b> = √(30² + 40²)<br>= <b>50 N</b> ทิศ 53° จากทิศตะวันออก', cls: 'eq' },
    { at: 11.0, html: 'พื้นลื่น (ไม่มีแรงเสียดทาน) กล่อง 10 kg<br>จึงเคลื่อนที่<b>ไปตามทิศแรงลัพธ์</b>' },
    { at: 13.0, html: 'a = ΣF / m = 50 / 10 = <b>5 m/s²</b>', cls: 'eq' },
  ]);
  return s;
}

// 3. equilibrium: (a) tug of war at rest, (b) constant velocity push
function sEquil(t) {
  const G = 880, K = 2.6; // px per newton
  let s = '';
  if (t < 10.5) {
    s += sideWorld(0, 70, G, false);
    const C = [960, G - 80];
    const pull = Math.sin(t * TAU * 1.4) * 5;
    s += `<line x1="${C[0] - 80}" y1="${C[1]}" x2="${660 + pull}" y2="${C[1] - 10}" stroke="#8d6e63" stroke-width="8"/>`;
    s += kingAt(560 + pull, G, 0.3, { t, eyes: 'angry', mouth: 0, armL: [285, 580, [50, 0]], armR: [360, 300, [40, -40]], tilt: -10 });
    s += `<line x1="${C[0] + 80}" y1="${C[1]}" x2="${1290 - pull}" y2="${C[1] - 10}" stroke="#8d6e63" stroke-width="8"/>`;
    s += `<g transform="translate(${1390 - pull} ${G - 230}) scale(0.48)">${sun({ t, mood: 'hot', mouth: 0, heat: 0.3, look: [-1, 0.3], rayWave: 2 })}</g>`;
    s += crate(C[0], C[1], 160);
    const a1 = easeOutCubic(prog(t, 1.0, 1.6));
    if (a1 > 0) {
      s += arrow(C[0], C[1], C[0] - 50 * K * 1.7 * a1, C[1], '#f77f00', a1 > 0.9 ? '50 N' : '', 'end', { off: [10, -44] });
      s += arrow(C[0], C[1], C[0] + 50 * K * 1.7 * a1, C[1], '#e9c46a', a1 > 0.9 ? '50 N' : '', 'end', { off: [-10, -44] });
    }
    const a2 = easeOutCubic(prog(t, 3.6, 4.2));
    if (a2 > 0) {
      s += arrow(C[0] - 30, C[1], C[0] - 30, C[1] + 100 * K * 0.9 * a2, '#7b2cbf', a2 > 0.9 ? 'W = 100 N' : '', 'end', { off: [-110, -40] });
      s += arrow(C[0] + 30, C[1], C[0] + 30, C[1] - 100 * K * 0.9 * a2, '#1d70a2', a2 > 0.9 ? 'N = 100 N' : '', 'end', { off: [110, 30] });
    }
    s += sceneTitle(t, 'สมดุลของแรง (ΣF = 0)', '3');
    s += panel(t, 1180, 40, 700, 440, [
      { at: 1.0, html: 'ชักเย่อ! ซ้าย <b>50 N</b> ขวา <b>50 N</b>' },
      { at: 3.6, html: 'แนวดิ่ง: W = mg = 10 × 10 = <b>100 N</b><br>พื้นดันขึ้น N = <b>100 N</b>' },
      { at: 6.2, html: 'ทุกแนวหักล้างกันหมด<br><b>ΣF = 0</b> → อยู่ใน<b>สมดุล</b>', cls: 'eq' },
      { at: 8.0, html: 'กล่องจึง<b>อยู่นิ่ง</b> (a = 0)' },
    ]);
  } else {
    // (b) constant velocity 2 m/s, push 20 N = friction 20 N
    const tau = t - 10.5, v = 2, pxPerM = 80;
    const x = v * tau; // metres
    const camX = x * pxPerM - 760 + 3 * pxPerM;
    const cxS = 3 * pxPerM + x * pxPerM - camX; // crate screen x (constant)
    s += sideWorld(camX, pxPerM, G, true);
    const C = [cxS + 160, G - 80];
    const step = Math.sin(tau * TAU * 1.6);
    s += kingAt(C[0] - 225, G + Math.abs(step) * -8, 0.3, { t, eyes: 'happy', mouth: 0, armL: [330, 320, [60, -20]], armR: [400, 360, [60, -20]], tilt: 6 + step * 2 });
    s += crate(C[0], C[1], 160);
    const a = easeOutCubic(prog(tau, 0.6, 1.2));
    if (a > 0) {
      s += arrow(C[0] - 80, C[1] - 20, C[0] - 80 + 20 * K * 3 * a, C[1] - 20, '#f77f00', a > 0.9 ? 'แรงเข็น 20 N' : '', 'end', { off: [70, -40], size: 36 });
      s += arrow(C[0] + 40, G - 6, C[0] + 40 - 20 * K * 3 * a, G - 6, '#e63946', a > 0.9 ? 'แรงเสียดทาน 20 N' : '', 'end', { off: [-30, 44], size: 36 });
    }
    s += graph(1300, 40, 580, 330, 8, 4, () => v, Math.min(tau, 8), { vStep: 1 });
    s += readout(60, 160, [['v', `${f1(v)} m/s`, '#FFE45C'], ['ΣF', '0 N', '#8be9a8']]);
    s += panel(tau, 660, 30, 620, 480, [
      { at: 0.3, html: 'ราชาเข็นกล่องที่<b>เคลื่อนที่อยู่แล้ว</b>' },
      { at: 1.4, html: 'แรงเข็น 20 N = แรงเสียดทาน 20 N<br>→ <b>ΣF = 0</b> เหมือนกัน!', cls: 'eq' },
      { at: 3.6, html: 'จึงเคลื่อนที่ด้วย<b>ความเร็วคงที่ 2 m/s</b>' },
      { at: 6.0, html: '<b>สมดุล</b> = อยู่นิ่ง <b>หรือ</b> เคลื่อนที่ด้วย<br>ความเร็วคงที่ (กฎข้อ 1 ของนิวตัน)', cls: 'eq' },
    ]);
  }
  return s;
}

// 4. net force -> acceleration (Newton 2) with a live v-t graph
function sMotion(t) {
  const G = 880, K = 2.4, m = 10, f = 20, P = 70, pxPerM = 46;
  const tau = clamp(t - 3.5, 0, 7);
  const vAt = (q) => (q < 2 ? 5 * q : Math.max(0, 10 - 2 * (q - 2)));
  const xAt = (q) => (q < 2 ? 2.5 * q * q : 10 + 10 * (Math.min(q, 7) - 2) - (Math.min(q, 7) - 2) ** 2);
  const v = vAt(tau), x = xAt(tau);
  const pushing = tau < 2;
  const aNow = tau === 0 ? 0 : pushing ? (P - f) / m : v > 0 ? -f / m : 0;
  const camX = x * pxPerM - 380;
  let s = sideWorld(camX, pxPerM, G, true);
  const cx = 380 + 200; // cart centre on screen (camera follows)
  // the king: pushes for 2 s, then lets go and stops ~1 m later
  const kingWorld = pushing ? x : 10 + 0.8 * easeOutCubic(clamp((tau - 2) / 0.8));
  const kx = cx - 245 + (kingWorld - x) * pxPerM; // behind the cart handle
  const run = pushing && tau > 0 ? Math.sin(tau * TAU * 2.4) : 0;
  const waving = tau >= 2.3;
  s += kingAt(kx, G + Math.abs(run) * -10, 0.3, {
    t, eyes: tau >= 2 ? 'happy' : 'angry', mouth: 0, tilt: pushing && tau > 0 ? 12 + run * 3 : 0,
    armL: waving ? [-285, 580, [-50, 0]] : [330, 300, [60, -20]],
    armR: waving ? [330, -40 + Math.sin(t * TAU * 1.5) * 40, [90, 20]] : [400, 340, [60, -20]],
  });
  s += cart(cx, G, x, pxPerM);
  // forces
  const show = prog(t, 3.5, 3.9);
  if (show > 0 && (tau < 7)) {
    if (pushing) s += arrow(cx - 175, G - 150, cx - 175 + P * K * show, G - 150, '#f77f00', 'แรงเข็น 70 N', 'end', { off: [40, -46], size: 34 });
    s += arrow(cx + 70, G - 6, cx + 70 - f * K * 2 * show, G - 6, '#e63946', 'แรงเสียดทาน 20 N', 'end', { off: [-40, 46], size: 34 });
    const net = pushing ? P - f : -f;
    if (tau > 0 || pushing) s += arrow(cx, G - 290, cx + net * K * 1.6 * show, G - 290, '#2a9d8f', `ΣF = ${net} N`, 'end', { off: [net > 0 ? 70 : -70, -40], size: 38 });
  }
  s += graph(1300, 40, 580, 360, 8, 12, vAt, tau, {
    vStep: 2,
    extra: (gx, gy) => (tau > 2.2 ? `<text class="lbl" x="${gx(1) - 10}" y="${gy(5) - 30}" font-size="26" fill="#0b6e4f" stroke-width="6" text-anchor="middle">ชัน = +5</text>` : '') +
      (tau > 5 ? `<text class="lbl" x="${gx(4.8) + 30}" y="${gy(5) - 30}" font-size="26" fill="#0b6e4f" stroke-width="6" text-anchor="middle">ชัน = −2</text>` : ''),
  });
  s += readout(1300, 420, [['t', `${f1(tau)} s`], ['v', `${f1(v)} m/s`, '#FFE45C'], ['a', `${f1(aNow)} m/s²`, '#8be9a8'], ['s', `${f1(x)} m`]]);
  s += sceneTitle(t, 'แรงลัพธ์ทำให้เกิดความเร่ง', '4');
  s += panel(t, 60, 150, 1200, 330, [
    { at: 0.4, html: 'รถเข็นฟักทอง <b>m = 10 kg</b> แรงเสียดทาน <b>20 N</b>' },
    { at: 4.0, html: 'ช่วง 0–2 s: ΣF = 70 − 20 = <b>50 N</b> → a = 50/10 = <b>5 m/s²</b> (เร็วขึ้น)', cls: 'eq' },
    { at: 6.6, html: 'ช่วง 2–7 s: ปล่อยมือ เหลือแรงเสียดทาน → a = −20/10 = <b>−2 m/s²</b> (ช้าลง)', cls: 'eq' },
    { at: 11.0, html: 'หยุดที่ t = 7 s ไปได้ <b>35 m</b> = พื้นที่ใต้กราฟ v–t' },
  ]);
  return s;
}

// 5. summary
function sSummary(t) {
  let s = `<rect width="${W}" height="${H}" fill="url(#night)"/>`;
  s += kingAt(360, 1000, 0.5, { t, eyes: 'happy', mouth: 0, shades: prog(t, 0.3, 0.8), armR: [330, -60 + Math.sin(t * TAU * 1.2) * 30, [90, 20]], armL: [-285, 580, [-50, 0]] });
  s += panel(t, 720, 120, 1140, 840, [
    { at: 0.2, html: 'สรุป', cls: 'h' },
    { at: 0.8, html: '① <b>เวกเตอร์</b> มีทั้งขนาดและทิศทาง (การกระจัด แรง ความเร็ว)<br>&nbsp;&nbsp;&nbsp;&nbsp;<b>สเกลาร์</b> มีแค่ขนาด (ระยะทาง มวล เวลา)' },
    { at: 2.6, html: '② แรงหลายแรงรวมกันเป็น<b>แรงลัพธ์ ΣF</b> ด้วยวิธีหางต่อหัว' },
    { at: 4.4, html: '③ <b>ΣF = 0</b> → สมดุล: อยู่นิ่ง หรือเคลื่อนที่ด้วยความเร็วคงที่', cls: 'eq' },
    { at: 6.2, html: '④ <b>ΣF ≠ 0</b> → เกิดความเร่ง <b>a = ΣF / m</b> ในทิศของแรงลัพธ์', cls: 'eq' },
  ]);
  return s;
}

const SCENES = [
  { dur: 4.5, draw: sTitle },
  { dur: 17, draw: sVector },
  { dur: 18, draw: sAdd },
  { dur: 22, draw: sEquil },
  { dur: 16, draw: sMotion },
  { dur: 11, draw: sSummary },
];
const TOTAL = SCENES.reduce((a, s) => a + s.dur, 0);
window.SCENE_INFO = { w: W, h: H, fps: FPS, dur: TOTAL };

window.renderFrame = (t) => {
  let acc = 0, i = 0;
  while (i < SCENES.length - 1 && t >= acc + SCENES[i].dur) acc += SCENES[i++].dur;
  const lt = t - acc, d = SCENES[i].dur;
  const fade = Math.max(i > 0 ? 1 - prog(lt, 0, 0.35) : 0, i < SCENES.length - 1 ? prog(lt, d - 0.35, d) : prog(lt, d - 0.8, d));
  stage.innerHTML = BASE_DEFS + SCENES[i].draw(lt) + (fade > 0 ? `<rect width="${W}" height="${H}" fill="#000" opacity="${fade.toFixed(3)}"/>` : '');
};

const q = new URLSearchParams(location.search);
window.renderFrame(q.has('t') ? +q.get('t') : 0);
