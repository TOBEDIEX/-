// Sun character + shared SVG gradients (DEFS). Shared by tiktok-anim and physics-anim.
// Uses helpers (clamp, easeInCubic, TAU) that the page's engine script defines.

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

