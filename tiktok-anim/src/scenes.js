// Scene engine + sun character (now a supporting cast member). Scenes live in king.js. Deterministic: renderFrame(t) draws the frame at time t (seconds).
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
// Black placeholder for real product footage, with a dim shot guide. Params: dur, n, of, title, line
if (SCENE === 'slate') SCENES.slate = { w: 1080, h: 1920, dur: +params.get('dur'), audioAt: 0.25 };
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

function basket(x, y, sc) {
  return `<g transform="translate(${x} ${y}) scale(${sc})">
    <path d="M -70 -20 Q -70 -95 0 -95 Q 70 -95 70 -20" fill="none" stroke="#3a1300" stroke-width="16" stroke-linecap="round"/>
    <path d="M -70 -20 Q -70 -95 0 -95 Q 70 -95 70 -20" fill="none" stroke="#FFD166" stroke-width="7" stroke-linecap="round"/>
    <path d="M -100 -24 L 100 -24 L 80 70 Q 76 86 60 86 L -60 86 Q -76 86 -80 70 Z" fill="#FF5A36" stroke="#3a1300" stroke-width="9" stroke-linejoin="round"/>
    <path d="M -50 0 L -42 64 M 0 0 L 0 64 M 50 0 L 42 64 M -88 30 L 88 30" stroke="#B5230B" stroke-width="8" stroke-linecap="round"/>
    <rect x="-112" y="-40" width="224" height="30" rx="15" fill="#FF7B54" stroke="#3a1300" stroke-width="9"/>
  </g>`;
}

function fitCaptions() {
  stage.querySelectorAll('text[data-max]').forEach((el) => {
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
  else if (SCENE === 'slate') svg = slate(t);
  else if (SCENE === 'overlay_chill') svg = overlay(t, 'chill');
  else svg = overlay(t, 'wow');
  stage.innerHTML = svg;
  fitCaptions();
};

if (ALPHA) document.body.style.background = 'transparent';
window.renderFrame(params.has('t') ? +params.get('t') : 0);
