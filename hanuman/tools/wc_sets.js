// Watercolour source art for the Lanka opening, as depth layers (flat colour + ink lines).
// node wc_sets.js <outdir>   -> <outdir>/<set>/<layer>.png + manifest.json
// Layers are 15% wider/taller than the frame so the camera can pan and push.
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const OUT = process.argv[2];
const W = 2208, H = 1242;

function rng(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
  t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const pick = (r, a) => a[Math.floor(r() * a.length)];

const C = {
  sky: [['0', '#1c2660'], ['.42', '#463b8c'], ['.72', '#a9506c'], ['.88', '#e5845a'], ['1', '#f4ae66']],
  ink: '#21183a', moon: '#fff8e6',
  far: '#6b5d9c', farRoof: '#7d5a92',
  body: ['#7a6aa8', '#6d5e9a', '#86709f', '#635c95', '#7b6498'],
  roof: ['#b0466a', '#9c3c60', '#c25a5c', '#8e3a66', '#b8525a'],
  trim: '#e5b04a', win: '#ffcf6a', wall: '#6a5a8e', stone: '#7c6c9c',
  fireO: '#f0602a', fireI: '#ffd04a', glow: '#ff9a4a', smoke: '#4d4580',
  sea: '#26305f', glint: '#f2a05a', rock: '#3a3264',
};
const st = (w = 3) => ` stroke="${C.ink}" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="round"`;

// ---------------------------------------------------------------- shapes
function prasat(cx, base, s, body, roof, ink = 3) {
  let o = '';
  const bw = 135 * s, bh = 105 * s;
  let y = base - bh;
  const tiers = [[190, 62], [150, 56], [112, 50]];
  const tops = [];
  tiers.forEach(([w, h]) => { tops.push([y, w * s, h * s]); y -= h * s * .82; });
  const sw = 30 * s;
  // spire first (behind roofs)
  let d = `M${cx - sw * .9},${y}`;
  for (let k = 0; k < 6; k++) { const r = sw * (.9 - k * .13), yy = y - k * 26 * s; d += `Q${cx - r - 8 * s},${yy - 13 * s} ${cx - r * .8},${yy - 26 * s}`; }
  d += `L${cx},${y - 230 * s}`;
  for (let k = 5; k >= 0; k--) { const r = sw * (.9 - k * .13), yy = y - k * 26 * s; d += `L${cx + r * .8},${yy - 26 * s}Q${cx + r + 8 * s},${yy - 13 * s} ${cx + r * .9},${yy}`; }
  o += `<path d="${d}Z" fill="${body}"${st(ink)}/>`;
  o += `<path d="M${cx - sw},${y + 4}V${y - 30 * s}H${cx + sw}V${y + 4}Z" fill="${body}"${st(ink)}/>`;
  o += `<path d="M${cx - bw},${base}V${base - bh}H${cx + bw}V${base}Z" fill="${body}"${st(ink)}/>`;
  for (let i = 0; i < 5; i++) {
    const x = cx - bw + (i + .5) * (2 * bw / 5), w = 12 * s, h = 40 * s, yb = base - 18 * s;
    o += `<path d="M${x - w},${yb}V${yb - h}Q${x},${yb - h - 16 * s} ${x + w},${yb - h}V${yb}Z" fill="${C.win}"/>`;
  }
  tops.forEach(([yy, w, h]) => {
    const t = w - 58 * s;
    o += `<path d="M${cx - w},${yy}L${cx - t},${yy - h}H${cx + t}L${cx + w},${yy}Z" fill="${roof}"${st(ink)}/>`;
    o += `<path d="M${cx - w},${yy - 3 * s}H${cx + w}" stroke="${C.trim}" stroke-width="${7 * s}"/>`;
    for (const sx of [-1, 1])
      o += `<path d="M${cx + sx * w},${yy}q${sx * 18 * s},${-3 * s} ${sx * 14 * s},${-34 * s}q${-sx * 4 * s},${18 * s} ${-sx * 14 * s},${26 * s}Z" fill="${C.trim}"${st(ink * .7)}/>`;
  });
  return o;
}
function house(r, x, base, w, h) {
  const body = pick(r, C.body), roof = pick(r, C.roof), kind = r();
  let o = `<path d="M${x},${base}V${base - h}H${x + w}V${base}Z" fill="${body}"${st(2.5)}/>`;
  const rh = w * (.45 + r() * .25);
  if (kind < .45) {                       // Thai gable with finials
    o += `<path d="M${x - w * .1},${base - h}L${x + w / 2},${base - h - rh}L${x + w * 1.1},${base - h}Z" fill="${roof}"${st(2.5)}/>`;
    o += `<path d="M${x + w / 2},${base - h - rh}q${-4},${-18} ${6},${-26}" stroke="${C.trim}" stroke-width="5" fill="none"/>`;
  } else if (kind < .8) {                 // two-tier
    o += `<path d="M${x - w * .12},${base - h}L${x + w * .12},${base - h - rh * .55}H${x + w * .88}L${x + w * 1.12},${base - h}Z" fill="${roof}"${st(2.5)}/>`;
    o += `<path d="M${x + w * .14},${base - h - rh * .55}L${x + w / 2},${base - h - rh * 1.1}L${x + w * .86},${base - h - rh * .55}Z" fill="${roof}"${st(2.5)}/>`;
  } else {                                // flat roof + parapet
    o += `<path d="M${x - 4},${base - h}V${base - h - 14}H${x + w + 4}V${base - h}Z" fill="${roof}"${st(2.5)}/>`;
  }
  const nw = Math.max(1, Math.floor(w / 46));
  for (let i = 0; i < nw; i++) {
    const wx = x + (i + .5) * w / nw, ww = 9 + r() * 5, wh = h * (.25 + r() * .2);
    o += `<path d="M${wx - ww},${base - h * .2}V${base - h * .2 - wh}H${wx + ww}V${base - h * .2}Z" fill="${r() < .7 ? C.win : C.ink}" opacity=".95"/>`;
  }
  return { svg: o, top: base - h - rh, cx: x + w / 2 };
}
function flame(x, y, w, h, r) {
  const j = () => (r() - .5) * .22, c = .18 * w;
  const P = (fx, fy) => `${x + w * (fx + j())},${y - h * (fy + j() * .6)}`;
  const outer = `M${x - w / 2},${y}C${P(-.5, .45)} ${P(-.15, .45)} ${P(-.3, .82)}` +
    `C${P(-.02, .62)} ${P(.02, .72)} ${P(.04, 1)}C${P(.2, .62)} ${P(.32, .72)} ${P(.36, .6)}` +
    `C${P(.56, .35)} ${P(.5, .12)} ${x + w / 2},${y}Z`;
  const s = .56;
  const inner = `M${x - w * s / 2},${y}C${x - w * s / 2},${y - h * s * .5} ${x - w * .05},${y - h * s * .5} ${x + w * j()},${y - h * s}` +
    `C${x + w * .06},${y - h * s * .5} ${x + w * s / 2},${y - h * s * .4} ${x + w * s / 2},${y}Z`;
  return `<path d="${outer}" fill="${C.fireO}"/><path d="${inner}" fill="${C.fireI}"/>`;
}
const glowAt = (x, y, r, k = 1) => `<circle cx="${x}" cy="${y}" r="${r}" fill="url(#glow)" opacity="${k}"/>`;
const smokeAt = (x, y, rx, ry) => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${C.smoke}" filter="url(#soft)"/>`;

// ---------------------------------------------------------------- sets
const SETS = {};
// A: Lanka across the sea
(() => {
  const r = rng(11), L = {};
  L.sky = `<rect width="${W}" height="${H}" fill="url(#sky)"/>`;
  L.moon = `<circle cx="1640" cy="230" r="78" fill="${C.moon}"/>`;
  let isl = `<path d="M180,${880}Q420,790 700,770Q1100,740 1500,775Q1850,800 2060,${880}Z" fill="${C.far}"${st(2)}/>`;
  isl += prasat(1080, 770, .62, C.far, C.farRoof, 2) + prasat(820, 780, .38, C.far, C.farRoof, 2) + prasat(1380, 782, .42, C.far, C.farRoof, 2);
  for (let i = 0; i < 26; i++) { const x = 360 + i * 56 + r() * 20, w = 34 + r() * 26, h = 20 + r() * 26;
    if (Math.abs(x - 1080) < 150) continue; isl += house(r, x, 800 + r() * 20, w, h).svg; }
  L.island = isl;
  let gl = ''; for (let i = 0; i < 9; i++) gl += glowAt(420 + i * 180 + r() * 60, 760, 170 + r() * 80, .9);
  L.glow = gl;
  const fires = []; for (let i = 0; i < 18; i++) fires.push([380 + i * 85 + r() * 40, 790 + r() * 25, 26 + r() * 22, 40 + r() * 40]);
  L.fire = v => { const rr = rng(100 + v); return fires.map(([x, y, w, h]) => flame(x, y, w, h, rr)).join(''); };
  L.smoke = smokeAt(900, 560, 420, 130) + smokeAt(1400, 600, 320, 110) + smokeAt(600, 640, 260, 90);
  let sea = `<rect y="880" width="${W}" height="${H - 880}" fill="${C.sea}"/>`;
  for (let i = 0; i < 70; i++) { const y = 900 + Math.pow(r(), 1.6) * 330, x = 200 + r() * 1800, w = 30 + r() * 140 * (y - 860) / 380;
    sea += `<path d="M${x},${y}h${w}" stroke="#3a4680" stroke-width="${2 + (y - 880) / 80}" stroke-linecap="round"/>`; }
  L.sea = sea;
  let gli = ''; for (let i = 0; i < 46; i++) { const y = 900 + r() * 260, x = 700 + (r() - .5) * 700 * (1 + (y - 880) / 300), w = 20 + r() * 70;
    gli += `<path d="M${x},${y}h${w}" stroke="${C.glint}" stroke-width="${3 + (y - 880) / 90}" stroke-linecap="round" opacity=".9"/>`; }
  L.glint = gli;
  L.rocks = `<path d="M0,${H}V1010Q120,940 260,985Q340,1010 420,${H}Z" fill="${C.rock}"${st(3)}/>` +
            `<path d="M${W},${H}V990Q2060,930 1930,975Q1840,1010 1780,${H}Z" fill="${C.rock}"${st(3)}/>`;
  SETS.sea = { L, layers: [
    ['sky', 90, 'base'], ['moon', 89, 'lift'], ['glow', 50, 'lift'], ['island', 49, 'glaze'], ['fire', 48.9, 'lift', 3],
    ['smoke', 45, 'glaze'], ['sea', 30, 'over'], ['glint', 29.9, 'lift'], ['rocks', 9, 'over']] };
})();
// B: the burning city
(() => {
  const r = rng(23), L = {};
  L.sky = `<rect width="${W}" height="${H}" fill="url(#sky)"/>`;
  L.moon = `<circle cx="1800" cy="200" r="60" fill="${C.moon}"/>`;
  let far = prasat(1150, 700, 1.0, C.far, C.farRoof, 2.5) + prasat(500, 720, .55, C.far, C.farRoof, 2) + prasat(1750, 715, .6, C.far, C.farRoof, 2);
  for (let i = 0; i < 30; i++) { const x = i * 76 + r() * 30, w = 50 + r() * 40, h = 30 + r() * 40;
    if (Math.abs(x - 1150) < 180) continue; far += house(r, x, 730 + r() * 10, w, h).svg; }
  L.far = far;
  let gl = ''; for (let i = 0; i < 10; i++) gl += glowAt(r() * W, 640 + r() * 120, 200 + r() * 100);
  L.glow = gl;
  const ffar = []; for (let i = 0; i < 16; i++) ffar.push([100 + i * 135 + r() * 60, 690 + r() * 40, 50 + r() * 40, 70 + r() * 70]);
  L.fire_far = v => { const rr = rng(200 + v); return ffar.map(([x, y, w, h]) => flame(x, y, w, h, rr)).join(''); };
  L.smoke = smokeAt(700, 430, 480, 150) + smokeAt(1500, 380, 520, 160) + smokeAt(1150, 560, 380, 120);
  let mid = '', fmid = [];
  for (let x = -40; x < W + 40;) { const w = 90 + r() * 110, h = 70 + r() * 90, base = 960 + r() * 30;
    const hs = house(r, x, base, w, h); mid += hs.svg; if (r() < .5) fmid.push([hs.cx, hs.top + 10, w * .7, 110 + r() * 90]); x += w * (.8 + r() * .35); }
  L.mid = mid;
  L.fire_mid = v => { const rr = rng(300 + v); return fmid.map(([x, y, w, h]) => glowAt(x, y - 40, 170, .8) + flame(x, y, w, h, rr)).join(''); };
  let front = '', ffront = [];
  for (let x = -120; x < W + 120;) { const w = 260 + r() * 200, h = 120 + r() * 60, base = H + 20;
    const hs = house(r, x, base, w, h); front += hs.svg; if (r() < .45) ffront.push([hs.cx + (r() - .5) * w * .4, hs.top + 20, w * .45, 220 + r() * 120]); x += w * (.95 + r() * .2); }
  L.front = front;
  L.fire_front = v => { const rr = rng(400 + v); return ffront.map(([x, y, w, h]) => flame(x, y, w, h, rr)).join(''); };
  SETS.city = { L, layers: [
    ['sky', 90, 'base'], ['moon', 89, 'lift'], ['smoke', 60, 'glaze'], ['glow', 46, 'lift'], ['far', 45, 'glaze'], ['fire_far', 44.9, 'lift', 3],
    ['mid', 25, 'over'], ['fire_mid', 24.9, 'lift', 3], ['front', 12, 'over'], ['fire_front', 11.9, 'lift', 3]] };
})();
// C: the palace roof Hanuman stands on (ridge at y=720)
(() => {
  const r = rng(37), L = {};
  L.sky = `<rect width="${W}" height="${H}" fill="url(#sky)"/>`;
  L.moon = `<circle cx="1700" cy="210" r="70" fill="${C.moon}"/>`;
  let far = '';
  for (let i = 0; i < 34; i++) { const x = i * 66 + r() * 30, w = 44 + r() * 36, h = 26 + r() * 40; far += house(r, x, 900 + r() * 12, w, h).svg; }
  far += prasat(1700, 900, .55, C.far, C.farRoof, 2) + prasat(300, 905, .45, C.far, C.farRoof, 2);
  L.far = far;
  let gl = ''; for (let i = 0; i < 12; i++) gl += glowAt(r() * W, 840 + r() * 60, 220 + r() * 120);
  L.glow = gl;
  const ff = []; for (let i = 0; i < 22; i++) ff.push([40 + i * 100 + r() * 50, 880 + r() * 30, 40 + r() * 30, 70 + r() * 70]);
  L.fire_far = v => { const rr = rng(500 + v); return ff.map(([x, y, w, h]) => flame(x, y, w, h, rr)).join(''); };
  L.smoke = smokeAt(500, 520, 520, 170) + smokeAt(1500, 600, 480, 150);
  // the big roof: ridge 760..1450 at y=720, slopes down to eaves at y=1000, lower tier below
  const rx0 = 640, rx1 = 1560, ry = 720, ey = 1010;
  let roof = `<path d="M${rx0 - 330},${ey}L${rx0},${ry}H${rx1}L${rx1 + 330},${ey}Z" fill="#a8405e"${st(4)}/>`;
  for (let i = 1; i < 9; i++) { const y = ry + (ey - ry) * i / 9, k = i / 9;
    roof += `<path d="M${rx0 - 330 * k},${y}H${rx1 + 330 * k}" stroke="#7e2f4c" stroke-width="3" opacity=".7"/>`; }
  for (let x = rx0 + 30; x < rx1; x += 46) roof += `<path d="M${x},${ry + 6}L${x + (x - 1100) * .32},${ey - 6}" stroke="#7e2f4c" stroke-width="2" opacity=".35"/>`;
  roof += `<path d="M${rx0 - 6},${ry - 4}H${rx1 + 6}" stroke="${C.trim}" stroke-width="14"${''}/>`;
  for (const [sx, x0] of [[-1, rx0 - 330], [1, rx1 + 330]])
    roof += `<path d="M${x0},${ey}q${sx * 50},${-8} ${sx * 40},${-110}q${-sx * 12},${60} ${-sx * 42},${86}Z" fill="${C.trim}"${st(3)}/>`;
  roof += `<path d="M${rx0 - 360},${ey}H${rx1 + 360}V${ey + 22}H${rx0 - 360}Z" fill="${C.trim}"${st(3)}/>`;
  roof += `<path d="M${rx0 - 520},${H}L${rx0 - 380},${ey + 22}H${rx1 + 380}L${rx1 + 520},${H}Z" fill="#963a58"${st(4)}/>`;
  L.roof = roof;
  const fr = [[rx0 - 300, ey + 10, 160, 260], [rx1 + 340, ey + 10, 180, 300], [rx0 - 470, H - 40, 220, 360], [rx1 + 520, H - 30, 220, 340]];
  L.fire_roof = v => { const rr = rng(600 + v); return fr.map(([x, y, w, h]) => glowAt(x, y - 120, 260, .7) + flame(x, y, w, h, rr)).join(''); };
  SETS.roof = { L, ridge: [(rx0 + rx1) / 2, ry], layers: [
    ['sky', 90, 'base'], ['moon', 89, 'lift'], ['smoke', 60, 'glaze'], ['glow', 41, 'lift'], ['far', 40, 'glaze'], ['fire_far', 39.9, 'lift', 3],
    ['roof', 10, 'over'], ['fire_roof', 9.9, 'lift', 3]] };
})();

const DEFS = `<defs>
 <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">${C.sky.map(([o, c]) => `<stop offset="${o}" stop-color="${c}"/>`).join('')}</linearGradient>
 <radialGradient id="glow"><stop offset="0" stop-color="${C.glow}" stop-opacity=".95"/><stop offset=".5" stop-color="${C.glow}" stop-opacity=".35"/><stop offset="1" stop-color="${C.glow}" stop-opacity="0"/></radialGradient>
 <filter id="soft" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="45"/></filter></defs>`;

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: W, height: H } });
  const manifest = {};
  for (const [set, def] of Object.entries(SETS)) {
    fs.mkdirSync(path.join(OUT, set), { recursive: true });
    manifest[set] = { layers: [], ridge: def.ridge || null, size: [W, H] };
    for (const [name, depth, mode, variants] of def.layers) {
      const vs = variants || 1;
      for (let v = 0; v < vs; v++) {
        const body = typeof def.L[name] === 'function' ? def.L[name](v) : def.L[name];
        await page.setContent(`<html><body style="margin:0;background:transparent"><svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">${DEFS}${body}</svg></body></html>`);
        await page.screenshot({ path: path.join(OUT, set, vs > 1 ? `${name}_${v}.png` : `${name}.png`), omitBackground: true });
      }
      manifest[set].layers.push({ name, depth, mode, variants: vs });
    }
    process.stdout.write(set + ' ');
  }
  fs.writeFileSync(path.join(OUT, 'manifest.json'), JSON.stringify(manifest, null, 1));
  await browser.close();
  console.log('done');
})();
