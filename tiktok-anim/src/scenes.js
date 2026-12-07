// Sun mascot scenes. Deterministic: renderFrame(t) draws the frame at time t (seconds).
// URL params: scene=hook|cta|overlay_chill|overlay_wow, alpha=1 (transparent bg for overlays)
// window.ENV (set by render.mjs): mouth-open envelope, one value per frame at FPS, for the scene's voice.

const params = new URLSearchParams(location.search);
const SCENE = params.get('scene') || 'hook';
const ALPHA = params.get('alpha') === '1';
const FPS = 30;

const SCENES = {
  hook: { w: 1080, h: 1920, dur: 3.0, audioAt: 0.1 },
  cta: { w: 1080, h: 1920, dur: 5.0, audioAt: 0.25 },
  overlay_chill: { w: 1080, h: 1080, dur: 4.0 },
  overlay_wow: { w: 1080, h: 1080, dur: 4.0 },
};
const S = SCENES[SCENE];
window.SCENE_INFO = { ...S, fps: FPS, scene: SCENE };

const stage = document.getElementById('stage');
stage.setAttribute('width', S.w);
stage.setAttribute('height', S.h);
stage.setAttribute('viewBox', `0 0 ${S.w} ${S.h}`);

// ---------- math helpers ----------
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const prog = (t, a, b) => clamp((t - a) / (b - a));
const easeOutCubic = (x) => 1 - Math.pow(1 - x, 3);
const easeInCubic = (x) => x * x * x;
const easeOutBack = (x) => { const c1 = 1.9, c3 = c1 + 1; return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2); };
const TAU = Math.PI * 2;
const lerp = (a, b, x) => a + (b - a) * x;

function mouthAt(t) {
  const env = window.ENV || [];
  const f = Math.round((t - (S.audioAt || 0)) * FPS);
  if (f < 0 || f >= env.length) return 0;
  // light smoothing across neighbours so the mouth does not flicker
  const a = env[Math.max(0, f - 1)], b = env[f], c = env[Math.min(env.length - 1, f + 1)];
  return clamp((a + 2 * b + c) / 4 * 1.25);
}

// ---------- the sun mascot ----------
// Drawn around (0,0); body radius 170. Returns an SVG string.
function sun(o) {
  const { t, mood = 'hot', mouth = 0, heat = 0, look = [0, 0], blink = 0, arm = null } = o;
  let s = '';
  // rays
  const rot = t * (o.rotSpeed ?? 18); // deg/s
  let rays = '';
  for (let i = 0; i < 12; i++) {
    const len = 255 + (o.rayWave ? Math.sin(t * TAU * o.rayWave + i * 1.3) * 18 : 0);
    const a = (i / 12) * 360;
    rays += `<path transform="rotate(${a})" d="M -34 -178 Q 0 ${-len - 12} 34 -178 Z" fill="url(#rayG)" stroke="#E36414" stroke-width="6" stroke-linejoin="round"/>`;
  }
  s += `<g transform="rotate(${rot})">${rays}</g>`;
  // arm behind body when pointing
  if (arm) {
    const [hx, hy] = arm;
    s += `<path d="M 0 60 Q ${hx * 0.45} ${hy * 0.2 + 120} ${hx} ${hy}" fill="none" stroke="#E36414" stroke-width="46" stroke-linecap="round"/>`;
    s += `<path d="M 0 60 Q ${hx * 0.45} ${hy * 0.2 + 120} ${hx} ${hy}" fill="none" stroke="#FFB703" stroke-width="32" stroke-linecap="round"/>`;
    s += `<circle cx="${hx}" cy="${hy}" r="34" fill="#FFC93C" stroke="#E36414" stroke-width="7"/>`;
  }
  // body
  s += `<circle r="172" fill="url(#bodyG)" stroke="#E36414" stroke-width="8"/>`;
  if (heat > 0) s += `<circle r="168" fill="#FF1E00" opacity="${(heat * 0.42).toFixed(3)}"/>`;
  s += `<ellipse cx="-62" cy="-105" rx="50" ry="26" fill="#FFFFFF" opacity="0.35" transform="rotate(-25 -62 -105)"/>`;
  // cheeks
  s += `<ellipse cx="-102" cy="38" rx="30" ry="17" fill="#FF4D6D" opacity="${0.45 + heat * 0.3}"/>`;
  s += `<ellipse cx="102" cy="38" rx="30" ry="17" fill="#FF4D6D" opacity="${0.45 + heat * 0.3}"/>`;
  // eyes
  const [lx, ly] = look;
  if (mood === 'hot') {
    for (const side of [-1, 1]) {
      const ex = side * 60, ey = -28;
      const ry = 36 * (1 - blink * 0.92);
      s += `<ellipse cx="${ex}" cy="${ey}" rx="31" ry="${ry}" fill="#fff" stroke="#3a1300" stroke-width="5"/>`;
      if (blink < 0.6) s += `<circle cx="${ex + lx * 10}" cy="${ey + 8 + ly * 8}" r="14" fill="#2b0a00"/><circle cx="${ex + lx * 10 + 5}" cy="${ey + 3 + ly * 8}" r="4.5" fill="#fff"/>`;
      // heavy annoyed lid over the top of the eye
      s += `<path d="M ${ex - 36} ${ey - 40} L ${ex + 36} ${ey - 40} L ${ex + 36} ${ey - 6 + side * -6} Q ${ex} ${ey - 2} ${ex - 36} ${ey - 6 + side * 6} Z" fill="#FFAA00" stroke="#3a1300" stroke-width="5" stroke-linejoin="round"/>`;
      // angry brows slanting down to the middle
      s += `<path d="M ${side * 100} -92 L ${side * 28} -70" stroke="#3a1300" stroke-width="14" stroke-linecap="round"/>`;
    }
  } else if (mood === 'cool') {
    s += `<path d="M -128 -62 L 128 -62 L 120 -8 Q 112 22 70 22 Q 22 22 16 -18 L -16 -18 Q -22 22 -70 22 Q -112 22 -120 -8 Z" fill="#14141f" stroke="#000" stroke-width="5" stroke-linejoin="round"/>`;
    s += `<path d="M -100 -48 L -62 -48 L -96 4 Z" fill="#fff" opacity="0.35"/><path d="M 40 -48 L 78 -48 L 44 4 Z" fill="#fff" opacity="0.35"/>`;
    s += `<path d="M -150 -58 L -128 -58 M 128 -58 L 150 -58" stroke="#000" stroke-width="8" stroke-linecap="round"/>`;
  } else if (mood === 'relieved') {
    for (const side of [-1, 1]) {
      const ex = side * 60;
      s += `<path d="M ${ex - 30} -22 Q ${ex} -56 ${ex + 30} -22" fill="none" stroke="#3a1300" stroke-width="11" stroke-linecap="round"/>`;
    }
  } else if (mood === 'wow') {
    for (const side of [-1, 1]) {
      const ex = side * 62, ey = -34;
      s += `<ellipse cx="${ex}" cy="${ey}" rx="40" ry="${48 * (1 - blink * 0.92)}" fill="#fff" stroke="#3a1300" stroke-width="5"/>`;
      if (blink < 0.6) {
        s += `<circle cx="${ex + lx * 8}" cy="${ey + ly * 8}" r="22" fill="#2b0a00"/>`;
        // sparkle star in the pupil
        s += `<path transform="translate(${ex + lx * 8 + 6} ${ey + ly * 8 - 7}) scale(0.55)" d="M0 -16 L4 -4 L16 0 L4 4 L0 16 L-4 4 L-16 0 L-4 -4 Z" fill="#fff"/>`;
      }
      s += `<path d="M ${side * 30} -104 Q ${side * 62} -124 ${side * 96} -102" fill="none" stroke="#3a1300" stroke-width="11" stroke-linecap="round"/>`;
    }
  }
  // mouth
  const m = clamp(mouth);
  if (mood === 'hot') {
    if (m < 0.06) {
      s += `<path d="M -42 78 Q -28 66 -14 78 T 14 78 T 42 78" fill="none" stroke="#3a1300" stroke-width="10" stroke-linecap="round" stroke-linejoin="round"/>`;
    } else {
      const ry = 8 + m * 44, rx = 36 + m * 8;
      s += `<clipPath id="mclip"><ellipse cx="0" cy="82" rx="${rx}" ry="${ry}"/></clipPath>`;
      s += `<ellipse cx="0" cy="82" rx="${rx}" ry="${ry}" fill="#5a0d0d" stroke="#3a1300" stroke-width="7"/>`;
      s += `<ellipse clip-path="url(#mclip)" cx="0" cy="${82 + ry * 0.85}" rx="${rx * 0.7}" ry="${ry * 0.55}" fill="#FF6F7D"/>`;
    }
  } else if (mood === 'wow') {
    const ry = 22 + m * 30 + Math.sin(t * TAU) * 4;
    s += `<ellipse cx="0" cy="86" rx="${26 + m * 6}" ry="${ry}" fill="#5a0d0d" stroke="#3a1300" stroke-width="7"/>`;
  } else {
    if (m < 0.06) {
      s += `<path d="M -56 58 Q 0 112 56 58" fill="none" stroke="#3a1300" stroke-width="11" stroke-linecap="round"/>`;
    } else {
      const d = 34 + m * 58;
      s += `<clipPath id="mclip"><path d="M -58 56 Q 0 ${56 + d * 1.5} 58 56 Z"/></clipPath>`;
      s += `<path d="M -58 56 Q 0 ${56 + d * 1.5} 58 56 Z" fill="#5a0d0d" stroke="#3a1300" stroke-width="7" stroke-linejoin="round"/>`;
      s += `<ellipse clip-path="url(#mclip)" cx="0" cy="${56 + d * 0.75}" rx="34" ry="${d * 0.35}" fill="#FF6F7D"/>`;
    }
  }
  // sweat drops
  if (o.sweat) {
    const drops = [[128, -118, 0], [-150, -70, 0.37], [158, 6, 0.71]];
    for (const [x, y, ph] of drops) {
      const p = ((t * 1.25 + ph) % 1);
      const dy = easeInCubic(p) * 90, op = p < 0.8 ? 1 : (1 - p) / 0.2;
      s += `<g transform="translate(${x} ${y + dy})" opacity="${op.toFixed(3)}"><path d="M 0 -26 Q 18 2 14 12 A 15 15 0 1 1 -14 12 Q -18 2 0 -26 Z" fill="#48CAE4" stroke="#0077B6" stroke-width="4"/><ellipse cx="-5" cy="6" rx="4" ry="7" fill="#fff" opacity="0.8"/></g>`;
    }
  }
  return s;
}

const DEFS = `
<defs>
  <radialGradient id="bodyG" cx="40%" cy="35%" r="70%">
    <stop offset="0" stop-color="#FFF3A0"/><stop offset="0.55" stop-color="#FFD43B"/><stop offset="1" stop-color="#FF9F1C"/>
  </radialGradient>
  <linearGradient id="rayG" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#FFB703"/><stop offset="1" stop-color="#FB8500"/>
  </linearGradient>
  <linearGradient id="hotBg" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#D00000"/><stop offset="0.55" stop-color="#F48C06"/><stop offset="1" stop-color="#FFBA08"/>
  </linearGradient>
  <linearGradient id="coolBg" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#0077B6"/><stop offset="0.6" stop-color="#00B4D8"/><stop offset="1" stop-color="#90E0EF"/>
  </linearGradient>
  <linearGradient id="thermoG" x1="0" y1="1" x2="0" y2="0">
    <stop offset="0" stop-color="#FFBA08"/><stop offset="1" stop-color="#D00000"/>
  </linearGradient>
</defs>`;

// caption text that pops in at `at` seconds
function caption(t, at, x, y, size, text, fill = '#fff', maxW = 940, tilt = 0) {
  const p = prog(t, at, at + 0.28);
  if (p <= 0) return '';
  const sc = easeOutBack(p);
  const rot = tilt * (1 - p);
  return `<g transform="translate(${x} ${y}) rotate(${rot}) scale(${sc})"><text class="cap" data-max="${maxW}" x="0" y="0" font-size="${size}" fill="${fill}" stroke-width="${size * 0.2}">${text}</text></g>`;
}

function burst(cx, cy, t, color, n = 16, op = 0.18) {
  let s = `<g transform="translate(${cx} ${cy}) rotate(${t * 8})" opacity="${op}">`;
  for (let i = 0; i < n; i++) {
    const a1 = (i / n) * TAU, a2 = ((i + 0.5) / n) * TAU, R = 2200;
    s += `<path d="M 0 0 L ${Math.cos(a1) * R} ${Math.sin(a1) * R} L ${Math.cos(a2) * R} ${Math.sin(a2) * R} Z" fill="${color}"/>`;
  }
  return s + '</g>';
}

// ---------- scenes ----------
function hook(t) {
  const heat = prog(t, 0.2, 2.6);
  let s = DEFS + `<rect width="1080" height="1920" fill="url(#hotBg)"/>` + burst(540, 1000, t, '#FFE066', 18, 0.16);
  // heat shimmer lines rising
  for (let i = 0; i < 9; i++) {
    const y = 1920 - ((t * 260 + i * 230) % 2070);
    const x = 80 + (i * 131) % 920;
    s += `<path d="M ${x} ${y} q 20 -30 0 -60 t 0 -60 t 0 -60" fill="none" stroke="#FFF3B0" stroke-width="7" stroke-linecap="round" opacity="0.28"/>`;
  }
  // thermometer
  const lvl = lerp(0.3, 1, easeOutCubic(prog(t, 0.2, 2.5)));
  const deg = Math.round(lerp(34, 45, easeOutCubic(prog(t, 0.2, 2.5))));
  const tx = 118, top = 700, bot = 1190;
  s += `<g transform="translate(${Math.sin(t * 70) * heat * 3} 0)">`;
  s += `<rect x="${tx - 30}" y="${top - 10}" width="60" height="${bot - top + 20}" rx="30" fill="#fff" stroke="#3a1300" stroke-width="7"/>`;
  s += `<rect x="${tx - 16}" y="${bot - (bot - top) * lvl}" width="32" height="${(bot - top) * lvl}" rx="16" fill="url(#thermoG)"/>`;
  s += `<circle cx="${tx}" cy="${bot + 40}" r="52" fill="#D00000" stroke="#3a1300" stroke-width="7"/>`;
  s += `<text class="cap" x="${tx + 8}" y="${top - 40}" font-size="66" fill="#fff" stroke-width="13">${deg}°</text></g>`;
  // sun
  const pop = easeOutBack(prog(t, 0, 0.32));
  const shake = heat * 7;
  const sx = 570 + Math.sin(t * 61) * shake, sy = 1010 + Math.cos(t * 53) * shake + Math.sin(t * TAU * 1.5) * 10;
  const blink = (t > 1.85 && t < 1.97) ? 1 : 0;
  s += `<g transform="translate(${sx} ${sy}) scale(${1.32 * pop})">` + sun({ t, mood: 'hot', mouth: mouthAt(t), heat, look: [0.15, 0.2], blink, sweat: true, rayWave: 2 }) + '</g>';
  // steam puffs from the top of the head once it is really hot
  for (let i = 0; i < 3; i++) {
    const p = ((t * 0.9 + i / 3) % 1);
    const op = heat * Math.sin(p * Math.PI) * 0.75;
    s += `<circle cx="${sx - 90 + i * 90 + Math.sin(p * 6 + i) * 18}" cy="${sy - 420 - p * 160}" r="${26 + p * 34}" fill="#fff" opacity="${op.toFixed(3)}"/>`;
  }
  // captions (kept in the upper area, away from TikTok's bottom and right-side UI)
  s += caption(t, 0.1, 540, 330, 140, 'ร้อนขนาดนี้', '#fff', 940, -8);
  s += caption(t, 1.0, 540, 480, 104, 'จะย่างกันให้สุกเลยเหรอ!', '#FFE600', 960, 6);
  // end punch: zoom + white flash, ready to cut to the product
  const end = prog(t, 2.72, 3.0);
  const z = 1 + easeInCubic(end) * 0.35;
  return `<g transform="translate(540 960) scale(${z}) translate(-540 -960)">${s}</g><rect width="1080" height="1920" fill="#fff" opacity="${(easeInCubic(end) * 0.9).toFixed(3)}"/>`;
}

function basket(x, y, sc) {
  return `<g transform="translate(${x} ${y}) scale(${sc})">
    <path d="M -70 -20 Q -70 -95 0 -95 Q 70 -95 70 -20" fill="none" stroke="#3a1300" stroke-width="16" stroke-linecap="round"/>
    <path d="M -70 -20 Q -70 -95 0 -95 Q 70 -95 70 -20" fill="none" stroke="#FFD166" stroke-width="7" stroke-linecap="round"/>
    <path d="M -100 -24 L 100 -24 L 80 70 Q 76 86 60 86 L -60 86 Q -76 86 -80 70 Z" fill="#FF5A36" stroke="#3a1300" stroke-width="9" stroke-linejoin="round"/>
    <path d="M -50 0 L -42 64 M 0 0 L 0 64 M 50 0 L 42 64 M -88 30 L 88 30" stroke="#B5230B" stroke-width="8" stroke-linecap="round"/>
    <rect x="-112" y="-40" width="224" height="30" rx="15" fill="#FF7B54" stroke="#3a1300" stroke-width="9"/>
  </g>`;
}

function cta(t) {
  let s = DEFS + `<rect width="1080" height="1920" fill="url(#coolBg)"/>` + burst(560, 950, t, '#CAF0F8', 18, 0.14);
  // breeze streaks
  for (let i = 0; i < 10; i++) {
    const y = 140 + i * 175;
    const x = ((t * 900 + i * 377) % 1700) - 400;
    s += `<path d="M ${x} ${y} q 120 -24 240 0 t 240 0" fill="none" stroke="#fff" stroke-width="8" stroke-linecap="round" opacity="0.32"/>`;
  }
  // sun slides in from the right
  const inP = easeOutBack(prog(t, 0, 0.4));
  const sx = lerp(1450, 600, inP), sy = 930 + Math.sin(t * TAU * 0.9) * 14;
  const point = easeOutCubic(prog(t, 2.05, 2.35));
  const arm = point > 0 ? [lerp(-120, -255, point), lerp(150, 290, point)] : null;
  s += `<g transform="translate(${sx} ${sy}) rotate(${Math.sin(t * TAU * 0.9) * 3}) scale(1.22)">` + sun({ t, mood: 'cool', mouth: mouthAt(t), arm, rayWave: 1 }) + '</g>';
  // captions
  s += caption(t, 0.25, 540, 300, 100, 'ใครร้อนจนจะกลายเป็น', '#fff', 960, -6);
  const wob = t > 1.4 ? Math.sin(t * TAU * 2) * 2.5 : 0;
  s += `<g transform="rotate(${wob} 540 450)">` + caption(t, 1.15, 540, 470, 170, 'หมูแดดเดียว', '#FFE600', 960, 10) + '</g>';
  // basket + CTA, bottom-left where TikTok shows the product link
  const bp = prog(t, 2.2, 2.5);
  if (bp > 0) {
    const bob = Math.sin(t * TAU * 1.6) * 10;
    s += basket(250, 1430 + bob, 1.15 * easeOutBack(bp));
    s += caption(t, 2.3, 640, 1440, 92, 'พิกัดในตะกร้า!', '#fff', 700, -4);
    // arrow pointing down-left toward the product anchor
    const ap = prog(t, 2.5, 2.7);
    if (ap > 0) {
      const k = Math.abs(Math.sin(t * TAU * 1.8)) * 22;
      s += `<g transform="translate(${250 - k * 0.7} ${1610 + k}) rotate(135) scale(${easeOutBack(ap)})" >
        <path d="M -60 -28 L 20 -28 L 20 -62 L 82 0 L 20 62 L 20 28 L -60 28 Z" fill="#FFE600" stroke="#3a1300" stroke-width="10" stroke-linejoin="round"/></g>`;
    }
  }
  return s;
}

function overlay(t, kind) {
  let s = DEFS;
  if (!ALPHA) s += `<rect width="1080" height="1080" fill="#00FF00"/>`;
  const L = 4; // loop length: every motion below completes whole cycles in L seconds
  const w = (n) => Math.sin((t / L) * TAU * n);
  if (kind === 'chill') {
    // wind gusts from the left (a fan blowing on it)
    for (let i = 0; i < 5; i++) {
      const p = ((t / L) * 2 + i / 5) % 1;
      const x = lerp(-120, 760, p), y = 300 + i * 120;
      const op = Math.sin(p * Math.PI) * 0.9;
      s += `<path d="M ${x} ${y} q 70 -22 140 0 t 140 0" fill="none" stroke="#ffffff" stroke-width="14" stroke-linecap="round" opacity="${op.toFixed(3)}"/>`;
      s += `<path d="M ${x} ${y} q 70 -22 140 0 t 140 0" fill="none" stroke="#0096C7" stroke-width="5" stroke-linecap="round" opacity="${op.toFixed(3)}"/>`;
    }
    s += `<g transform="translate(${560 + w(2) * 10} ${560 + w(4) * 8}) rotate(${w(2) * 5}) scale(1.3)">` + sun({ t, mood: 'relieved', mouth: 0, rayWave: 1.5, rotSpeed: 0 }) + '</g>';
  } else {
    // sparkles around a wowed face
    const pos = [[210, 260], [880, 300], [190, 830], [900, 820], [540, 140]];
    pos.forEach(([x, y], i) => {
      const sc = Math.max(0, Math.sin((t / L) * TAU * 2 + i * 1.7)) * 1.3;
      s += `<path transform="translate(${x} ${y}) rotate(${(t / L) * 360}) scale(${sc.toFixed(3)})" d="M0 -40 L10 -10 L40 0 L10 10 L0 40 L-10 10 L-40 0 L-10 -10 Z" fill="#FFF3A0" stroke="#E36414" stroke-width="5" stroke-linejoin="round"/>`;
    });
    const blink = (t > 2.6 && t < 2.72) ? 1 : 0;
    const bounce = Math.abs(Math.sin((t / L) * TAU * 2)) * -30;
    s += `<g transform="translate(540 ${580 + bounce}) scale(${1.3 + w(4) * 0.02})">` + sun({ t, mood: 'wow', mouth: 0.3 + 0.2 * Math.max(0, w(2)), look: [0, -0.2], blink, rayWave: 2, rotSpeed: 0 }) + '</g>';
  }
  return s;
}

function fitCaptions() {
  stage.querySelectorAll('text.cap[data-max]').forEach((el) => {
    const max = +el.dataset.max;
    if (el.getComputedTextLength() > max) {
      el.setAttribute('textLength', max);
      el.setAttribute('lengthAdjust', 'spacingAndGlyphs');
    }
  });
}

window.renderFrame = (t) => {
  let svg;
  if (SCENE === 'hook') svg = hook(t);
  else if (SCENE === 'cta') svg = cta(t);
  else if (SCENE === 'overlay_chill') svg = overlay(t, 'chill');
  else svg = overlay(t, 'wow');
  stage.innerHTML = svg;
  fitCaptions();
};

if (ALPHA) document.body.style.background = 'transparent';
window.renderFrame(params.has('t') ? +params.get('t') : 0);
