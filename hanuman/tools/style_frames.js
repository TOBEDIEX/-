// Style exploration: same moment (Hanuman on the wall of burning Lanka), 5 looks.
// node style_frames.js <hanuman.png> <outdir>
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
let [charPng, outDir, layerStyle] = process.argv.slice(2);
fs.mkdirSync(outDir, { recursive: true });
const CHAR = 'data:image/png;base64,' + fs.readFileSync(charPng).toString('base64');
const W = 1920, H = 1080, WALL = 900;

function rng(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
  t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

// ---------------------------------------------------------------- shared geometry
function prasat(cx, base, s) {
  const P = { body: [], roof: [], trim: [], win: [], spire: [] };
  const bw = 135 * s, bh = 105 * s;
  P.body.push(`M${cx - bw},${base}V${base - bh}H${cx + bw}V${base}Z`);
  for (let i = 0; i < 5; i++) {
    const x = cx - bw + (i + .5) * (2 * bw / 5), w = 12 * s, h = 40 * s;
    P.win.push(`M${x - w},${base - 18 * s}V${base - 18 * s - h}Q${x},${base - 30 * s - h * 1.3} ${x + w},${base - 18 * s - h}V${base - 18 * s}Z`);
  }
  let y = base - bh;
  [[190, 62], [150, 56], [112, 50]].forEach(([w, h]) => {
    w *= s; h *= s; const t = w - 58 * s;
    P.roof.push(`M${cx - w},${y}L${cx - t},${y - h}H${cx + t}L${cx + w},${y}Z`);
    P.trim.push(`M${cx - w},${y}h${-6 * s}q${-14 * s},${-4 * s} ${-10 * s},${-30 * s}q${6 * s},${16 * s} ${16 * s},${22 * s}Z`);
    P.trim.push(`M${cx + w},${y}h${6 * s}q${14 * s},${-4 * s} ${10 * s},${-30 * s}q${-6 * s},${16 * s} ${-16 * s},${22 * s}Z`);
    P.trim.push(`M${cx - w},${y - 4 * s}H${cx + w}v${8 * s}H${cx - w}Z`);
    y -= h * .82;
  });
  const sw = 30 * s;
  P.spire.push(`M${cx - sw},${y}V${y - 34 * s}H${cx + sw}V${y}Z`);
  y -= 34 * s;
  let d = `M${cx - sw * .9},${y}`;
  for (let k = 0; k < 6; k++) {            // stacked bulbs of a prang/chedi spire
    const r = sw * (.9 - k * .13), yy = y - k * 26 * s;
    d += `Q${cx - r - 8 * s},${yy - 13 * s} ${cx - r * .8},${yy - 26 * s}`;
  }
  d += `L${cx},${y - 230 * s}`;
  for (let k = 5; k >= 0; k--) {
    const r = sw * (.9 - k * .13), yy = y - k * 26 * s;
    d += `L${cx + r * .8},${yy - 26 * s}Q${cx + r + 8 * s},${yy - 13 * s} ${cx + r * .9},${yy}`;
  }
  P.spire.push(d + 'Z');
  return P;
}
function house(x, base, w, h) {
  return { body: `M${x},${base}V${base - h}H${x + w}V${base}Z`,
           roof: `M${x - w * .12},${base - h}L${x + w / 2},${base - h - w * .55}L${x + w * 1.12},${base - h}Z`,
           win: `M${x + w * .38},${base - h * .25}V${base - h * .7}H${x + w * .62}V${base - h * .25}Z` };
}
function flame(x, y, w, h, curl = 0) {
  const c = curl * w;
  return `M${x - w / 2},${y}C${x - w / 2},${y - h * .45} ${x - w * .15},${y - h * .45} ${x - w * .28 - c},${y - h * .82}` +
    `C${x - w * .02},${y - h * .62} ${x + w * .02},${y - h * .72} ${x + c * .5},${y - h}` +
    `C${x + w * .2},${y - h * .62} ${x + w * .32},${y - h * .72} ${x + w * .34 + c},${y - h * .58}` +
    `C${x + w * .56},${y - h * .35} ${x + w / 2},${y - h * .12} ${x + w / 2},${y}Z`;
}
const R = rng(7);
const HOUSES = [];
for (let i = 0; i < 26; i++) {
  const x = 60 + i * 72 + R() * 30, w = 55 + R() * 45, h = 40 + R() * 50, base = WALL - 8 + R() * 10;
  if (x > 1080 && x < 1420) continue;       // keep the palace clear
  HOUSES.push({ x, w, h, base, fire: R() < .55, fs: .8 + R() * .7 });
}
const MAIN = prasat(1250, 840, 1.45), EAST = prasat(1730, 860, .85), WEST = prasat(110, 870, .7);
const STARS = Array.from({ length: 140 }, () => [R() * W, R() * 560, .6 + R() * 1.6]);
const HX = 250, HS = .46, HY = WALL - 1668 * HS + 6;

// ---------------------------------------------------------------- style definitions
const S = {
  '1_flat_cartoon': {
    label: '1 · การ์ตูนแบน สดใส',
    sky: [['0', '#120d3a'], ['.55', '#3b2466'], ['.82', '#a8434a'], ['1', '#f08a4b']],
    stars: '#fff6d6', moon: '#fff1bd', far: '#2b1d55',
    body: '#3a2a62', roof: '#5a2d6e', trim: '#f2b84b', win: '#ffd56a', spire: '#47306f',
    hbody: '#3c2b5c', hroof: '#552e66', wall: '#4a3363', wallTop: '#634683',
    fireO: '#ff6a1a', fireI: '#ffd84a', glow: 'rgba(255,120,40,.45)', smoke: 'rgba(30,15,45,.55)',
    char: 'drop-shadow(0 0 10px rgba(255,150,60,.55))', grain: 0, curl: 0,
  },
  '2_paper_cut': {
    label: '2 · กระดาษตัดซ้อนชั้น',
    sky: [['0', '#252b55'], ['.6', '#5a4a7a'], ['.85', '#c4776a'], ['1', '#e9a46f']],
    stars: '#fdf3dc', moon: '#fbefd0', far: '#3d3a6b',
    body: '#4d4378', roof: '#7b3f63', trim: '#e9bf6a', win: '#ffd98a', spire: '#5b4c86',
    hbody: '#4f4270', hroof: '#86455f', wall: '#6a4f6e', wallTop: '#82627f',
    fireO: '#f2763a', fireI: '#ffd27a', glow: 'rgba(255,140,70,.35)', smoke: 'rgba(60,45,80,.45)',
    char: 'url(#sticker)', layer: 'url(#paper)', grain: .22, curl: 0,
  },
  '3_thai_mural': {
    label: '3 · จิตรกรรมไทยร่วมสมัย',
    sky: [['0', '#1a1a22'], ['.7', '#2a2230'], ['1', '#4a2a22']],
    stars: '#d9a441', moon: '#f3e3b8', far: '#3a3036', pattern: true,
    body: '#efe1c1', roof: '#a3261b', trim: '#d0a03a', win: '#3a1a10', spire: '#e8d6ae',
    hbody: '#e6d3ad', hroof: '#8e2a1d', wall: '#cdb48a', wallTop: '#e2cca0',
    fireO: '#d8401c', fireI: '#f4b13a', glow: 'rgba(216,64,28,.25)', smoke: 'rgba(40,30,30,.35)',
    stroke: '#3a1f12', sw: 2.5, char: 'sepia(.12)', grain: .28, curl: .35,
  },
  '4_watercolor': {
    label: '4 · นิทานภาพสีน้ำ',
    sky: [['0', '#33406e'], ['.55', '#6a5d8e'], ['.85', '#d28a74'], ['1', '#f1b98a']],
    stars: '#fffaf0', moon: '#fff6dc', far: '#6d6a95',
    body: '#6e6496', roof: '#9a5a7a', trim: '#e9c27a', win: '#ffe0a0', spire: '#7d72a4',
    hbody: '#706590', hroof: '#a46482', wall: '#8b7590', wallTop: '#a28ca4',
    fireO: '#f08a4a', fireI: '#ffe08a', glow: 'rgba(255,170,90,.4)', smoke: 'rgba(90,80,110,.35)',
    layer: 'url(#wash)', char: 'saturate(.92)', grain: .3, curl: 0, paperBg: true,
  },
  'wc_src': {
    label: 'watercolour source',
    sky: [['0', '#2c3a78'], ['.5', '#5b4f9a'], ['.8', '#d0705a'], ['1', '#f2a860']],
    stars: '#fff', moon: '#fbe7b0', far: '#7a74b0',
    body: '#6a5fa8', roof: '#b0466a', trim: '#e8b347', win: '#ffd36a', spire: '#7a6cb4',
    hbody: '#6f6298', hroof: '#b8526e', wall: '#8a7aa6', wallTop: '#a493bd',
    fireO: '#f2602a', fireI: '#ffcf3a', glow: 'rgba(255,140,60,.75)', smoke: 'rgba(70,60,110,.6)',
    stroke: '#241a3a', sw: 3, char: 'none', grain: 0, curl: .15,
  },
  '5_talung_bright': {
    label: '5 · หนังตะลุง แบบสว่าง',
    screen: true,
    stars: 'none', moon: 'rgba(255,255,240,.55)', far: 'rgba(150,60,50,.28)',
    body: 'rgba(110,30,40,.72)', roof: 'rgba(150,35,40,.8)', trim: 'rgba(220,150,40,.85)', win: 'rgba(255,240,180,.9)',
    spire: 'rgba(110,30,40,.72)',
    hbody: 'rgba(90,25,40,.78)', hroof: 'rgba(130,35,45,.82)', wall: 'rgba(70,20,25,.9)', wallTop: 'rgba(90,30,30,.9)',
    fireO: 'rgba(255,90,20,.85)', fireI: 'rgba(255,230,90,.9)', glow: 'rgba(255,160,60,.3)', smoke: 'rgba(90,40,30,.2)',
    char: 'drop-shadow(-26px 14px 12px rgba(70,25,10,.45))', grain: .12, curl: .2, rods: true,
  },
};

function svgFor(k, only) {
  const s = S[k];
  const st = s.stroke ? ` stroke="${s.stroke}" stroke-width="${s.sw}" stroke-linejoin="round"` : '';
  const g = (P, cls) => {
    let o = '';
    o += P.spire.map(d => `<path d="${d}" fill="${s.spire}"${st}/>`).join('');
    o += P.body.map(d => `<path d="${d}" fill="${cls === 'far' ? s.far : s.body}"${st}/>`).join('');
    o += P.roof.map(d => `<path d="${d}" fill="${cls === 'far' ? s.far : s.roof}"${st}/>`).join('');
    if (cls !== 'far') {
      o += P.trim.map(d => `<path d="${d}" fill="${s.trim}"/>`).join('');
      o += P.win.map(d => `<path d="${d}" fill="${s.win}"/>`).join('');
    }
    return o;
  };
  const fl = (x, y, w, h) => `<path d="${flame(x, y, w, h, s.curl)}" fill="${s.fireO}"${s.stroke ? ` stroke="${s.trim}" stroke-width="2"` : ''}/>` +
    `<path d="${flame(x, y, w * .55, h * .6, s.curl)}" fill="${s.fireI}"/>`;
  let bg = '';
  if (s.screen) {
    bg = `<rect width="${W}" height="${H}" fill="url(#scr)"/><rect width="${W}" height="${H}" fill="url(#weave)" opacity=".5"/>`;
  } else {
    bg = `<rect width="${W}" height="${H}" fill="${s.paperBg ? '#f3ead8' : '#000'}"/>` +
      `<rect width="${W}" height="${H}" fill="url(#sky)" ${s.paperBg ? 'filter="url(#wash)" opacity=".92"' : ''}/>`;
    if (s.pattern) bg += `<rect width="${W}" height="${WALL - 260}" fill="url(#flowers)" opacity=".8"/>`;
    bg += STARS.map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${s.stars}" opacity=".8"/>`).join('');
  }
  const moon = `<circle cx="1600" cy="170" r="66" fill="${s.moon}"${s.stroke ? ` stroke="${s.trim}" stroke-width="3"` : ''}/>`;
  // smoke plumes
  let smoke = '';
  [[1250, 380, 260], [600, 560, 200], [1700, 600, 170], [300, 640, 150]].forEach(([x, y, r], i) => {
    smoke += `<ellipse cx="${x}" cy="${y}" rx="${r}" ry="${r * .55}" fill="${s.smoke}" filter="url(#soft)"/>`;
  });
  let glows = '', houses = '', fires = '';
  HOUSES.forEach(h => {
    const p = house(h.x, h.base, h.w, h.h);
    houses += `<path d="${p.roof}" fill="${s.hroof}"${st}/><path d="${p.body}" fill="${s.hbody}"${st}/><path d="${p.win}" fill="${s.win}"/>`;
    if (h.fire) {
      const fx = h.x + h.w / 2, fy = h.base - h.h - h.w * .3;
      glows += `<circle cx="${fx}" cy="${fy - 30}" r="${110 * h.fs}" fill="url(#glow)"/>`;
      fires += fl(fx, fy + 10, h.w * .9 * h.fs, 95 * h.fs);
    }
  });
  // palace fires
  [[1120, 700, 80, 120], [1385, 700, 70, 110], [1700, 800, 60, 90]].forEach(([x, y, w, hh]) => {
    glows += `<circle cx="${x}" cy="${y - 40}" r="140" fill="url(#glow)"/>`; fires += fl(x, y, w, hh);
  });
  // wall with merlons
  let wall = `<path d="M0,${H}V${WALL}`;
  for (let x = 0; x < W; x += 64) wall += `H${x + 8}V${WALL - 26}H${x + 40}V${WALL}`;
  wall += `H${W}V${H}Z" fill="${s.wallTop}"${st}/>`;
  wall += `<rect y="${WALL + 22}" width="${W}" height="${H - WALL}" fill="${s.wall}"/>`;
  for (let r = 0; r < 4; r++) for (let x = (r % 2) * 60; x < W; x += 120)
    wall += `<rect x="${x}" y="${WALL + 22 + r * 40}" width="118" height="38" fill="none" stroke="rgba(0,0,0,.18)" stroke-width="2"/>`;
  const L = s.layer ? ` filter="${s.layer}"` : '';
  const rods = s.rods ? `<g stroke="rgba(40,15,5,.85)" stroke-width="7" stroke-linecap="round">
      <line x1="${HX + 470 * HS}" y1="${HY + 760 * HS}" x2="${HX + 470 * HS - 40}" y2="${H + 20}"/>
      <line x1="${HX + 790 * HS}" y1="${HY + 1040 * HS}" x2="${HX + 790 * HS + 60}" y2="${H + 20}"/>
      <line x1="${HX + 605 * HS}" y1="${HY + 700 * HS}" x2="${HX + 605 * HS}" y2="${H + 20}"/></g>` : '';
  const frame = s.screen ? `<rect x="0" y="0" width="${W}" height="${H}" fill="none" stroke="#2b1609" stroke-width="44"/>` : '';
  const grain = s.grain ? `<rect width="${W}" height="${H}" filter="url(#grain)" opacity="${s.grain}" style="mix-blend-mode:multiply"/>` : '';
  const PIECES = {
    sky: `<rect width="${W}" height="${H}" fill="url(#sky)"/>`,
    moon, far: g(WEST, 'far'), smoke, east: g(EAST), glow: glows, main: g(MAIN), houses, fires, wall };
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
<defs>
 <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">${(s.sky || []).map(([o, c]) => `<stop offset="${o}" stop-color="${c}"/>`).join('')}</linearGradient>
 <radialGradient id="glow"><stop offset="0" stop-color="${s.glow}"/><stop offset="1" stop-color="rgba(0,0,0,0)"/></radialGradient>
 <radialGradient id="scr" cx=".55" cy=".35" r=".8"><stop offset="0" stop-color="#fff4d2"/><stop offset=".55" stop-color="#f2c47e"/><stop offset="1" stop-color="#a65a28"/></radialGradient>
 <pattern id="weave" width="6" height="6" patternUnits="userSpaceOnUse"><path d="M0,3H6M3,0V6" stroke="rgba(120,70,30,.18)" stroke-width="1"/></pattern>
 <pattern id="flowers" width="90" height="90" patternUnits="userSpaceOnUse">
   <g fill="#c9962e"><circle cx="45" cy="45" r="4"/><circle cx="45" cy="34" r="3"/><circle cx="45" cy="56" r="3"/><circle cx="34" cy="45" r="3"/><circle cx="56" cy="45" r="3"/>
   <circle cx="0" cy="0" r="2.5"/><circle cx="90" cy="0" r="2.5"/><circle cx="0" cy="90" r="2.5"/><circle cx="90" cy="90" r="2.5"/></g></pattern>
 <filter id="blurFar" x="-10%" y="-10%" width="120%" height="120%"><feGaussianBlur stdDeviation="7"/></filter>
 <filter id="soft" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="40"/></filter>
 <filter id="grain"><feTurbulence type="fractalNoise" baseFrequency=".85" numOctaves="3" seed="3"/><feColorMatrix type="saturate" values="0"/></filter>
 <filter id="paper" x="-5%" y="-5%" width="110%" height="115%"><feDropShadow dx="0" dy="7" stdDeviation="7" flood-color="#000" flood-opacity=".45"/></filter>
 <filter id="sticker" x="-10%" y="-10%" width="120%" height="120%">
   <feMorphology in="SourceAlpha" operator="dilate" radius="7" result="d"/><feFlood flood-color="#fbf5e8"/><feComposite in2="d" operator="in" result="b"/>
   <feDropShadow in="b" dx="0" dy="8" stdDeviation="8" flood-opacity=".45" result="bs"/>
   <feMerge><feMergeNode in="bs"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
 <filter id="wash" x="-5%" y="-5%" width="110%" height="110%">
   <feTurbulence type="fractalNoise" baseFrequency=".012" numOctaves="3" seed="9" result="n"/>
   <feDisplacementMap in="SourceGraphic" in2="n" scale="18" xChannelSelector="R" yChannelSelector="G" result="dd"/>
   <feGaussianBlur in="dd" stdDeviation="1.2"/></filter>
</defs>
${only ? PIECES[only] : `${bg}${moon}
<g opacity="${s.screen ? 1 : .9}" ${s.screen ? 'filter="url(#blurFar)"' : ''}>${g(WEST, 'far')}</g>
${smoke}
<g${L}>${g(EAST)}</g>
<g${L}>${glows}${g(MAIN)}</g>
<g${L}>${houses}</g>
<g${L}>${fires}</g>
<g${L}>${wall}</g>
${rods}`}
${only ? '' : `<image href="${CHAR}" x="${HX}" y="${HY}" width="${1200 * HS}" height="${1800 * HS}" style="filter:${s.char}"/>
${grain}${frame}`}
</svg>`;
}

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: W, height: H } });
  if (layerStyle) {
    for (const nm of ['sky', 'moon', 'far', 'smoke', 'east', 'glow', 'main', 'houses', 'fires', 'wall']) {
      await page.setContent(`<html><body style="margin:0;background:transparent">${svgFor(layerStyle, nm)}</body></html>`);
      await page.screenshot({ path: path.join(outDir, nm + '.png'), omitBackground: true });
    }
    await browser.close(); console.log('layers done'); return;
  }
  for (const k of Object.keys(S).filter(k => k !== 'wc_src')) {
    await page.setContent(`<html><body style="margin:0">${svgFor(k)}</body></html>`);
    await page.screenshot({ path: path.join(outDir, k + '.png') });
    process.stdout.write(k + ' ');
  }
  // contact sheet with labels
  const imgs = Object.keys(S).map(k => 'data:image/png;base64,' + fs.readFileSync(path.join(outDir, k + '.png')).toString('base64'));
  await page.setViewportSize({ width: 1920, height: 1620 });
  await page.setContent(`<html><body style="margin:0;background:#111;display:grid;grid-template-columns:1fr 1fr;gap:12px;padding:12px;font-family:Waree">
   ${Object.keys(S).map((k, i) => `<div style="position:relative"><img src="${imgs[i]}" style="width:100%;display:block">
   <div style="position:absolute;left:12px;top:10px;color:#fff;font-size:30px;font-weight:700;-webkit-text-stroke:6px #000;paint-order:stroke fill">${S[k].label}</div></div>`).join('')}
  </body></html>`);
  await page.screenshot({ path: path.join(outDir, 'sheet.png'), fullPage: true });
  await browser.close();
  console.log('done');
})();
