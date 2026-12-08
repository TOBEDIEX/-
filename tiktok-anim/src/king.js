// "ราชาหัวฟักทอง" — Pumpkin Head King, the channel mascot, plus the scenes that star him.
// Look follows the channel profile art: faceted pumpkin head with a leaf, glowing pixel eyes and mouth,
// black gloves with orange-gem rings, black coat with red buttons, red rope crossed on the chest,
// black cloak with gold trim and red lining. Drawn chibi (big head) so the face reads on a phone.
// Loaded before scenes.js; uses its helpers (clamp, prog, ease*, lerp, TAU, mouthAt, sun, caption...) at call time.

const PX = 17; // pixel size for eyes and mouth

// Pixel bitmaps. '#' = glowing pixel, 'w' = white sparkle pixel. Written for the LEFT eye; the right eye is mirrored.
const EYES = {
  angry: ['##...', '####.', '#####', '#####'],
  squint: ['###..', '#####', '#####'],
  happy: ['.###.', '##.##', '#...#'],
  wow: ['.####.', '#ww###', '#w####', '######', '######', '.####.'],
  blink: ['#####'],
  round: ['.##.', '####', '####', '.##.'],
  tired: ['#####', '.###.'],
  sad: ['....#', '..###', '#####'],
};

function pixels(rows, cx, cy, mirror, color = '#FFE45C') {
  const h = rows.length, w = rows[0].length;
  let s = '';
  rows.forEach((row, r) => {
    [...row].forEach((ch, c) => {
      if (ch === '.') return;
      const col = mirror ? w - 1 - c : c;
      const x = cx + (col - w / 2) * PX, y = cy + (r - h / 2) * PX;
      s += `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${PX + 0.6}" height="${PX + 0.6}" fill="${ch === 'w' ? '#FFFFFF' : color}"/>`;
    });
  });
  return s;
}

function pixelMouth(m, cy) {
  // jagged pumpkin grin; opens by adding middle rows as the voice gets louder
  const k = Math.round(clamp(m) * 3);
  const rows = ['##.#####.##', ...Array(k).fill('###########'), '.##.###.##.'];
  return pixels(rows, 0, cy + (rows.length * PX) / 2 - PX, false);
}

const KING_DEFS = `
  <filter id="glow" x="-50%" y="-50%" width="200%" height="200%">
    <feGaussianBlur stdDeviation="7" result="b"/>
    <feComponentTransfer in="b" result="bs"><feFuncA type="linear" slope="0.8"/></feComponentTransfer>
    <feMerge><feMergeNode in="bs"/><feMergeNode in="SourceGraphic"/></feMerge>
  </filter>
  <clipPath id="headClip"><path d="M -120 -165 L 120 -165 L 185 -112 L 200 62 L 162 152 L -162 152 L -200 62 L -185 -112 Z"/></clipPath>`;

function pumpkinHead(o) {
  const { t, eyes = 'angry', mouth = 0, heat = 0, shades = null, blink = 0, eyeDX = 0, eyeDY = 0 } = o;
  const outline = 'M -120 -165 L 120 -165 L 185 -112 L 200 62 L 162 152 L -162 152 L -200 62 L -185 -112 Z';
  let s = '';
  // stem + leaf
  s += `<path d="M -16 -160 L -12 -208 L 14 -212 L 16 -160 Z" fill="#6B8E23" stroke="#1d0d00" stroke-width="7" stroke-linejoin="round"/>`;
  s += `<path d="M 10 -196 Q 52 -250 104 -214 Q 60 -182 10 -196 Z" fill="#7CB518" stroke="#1d0d00" stroke-width="7" stroke-linejoin="round"/>`;
  s += `<path d="M 22 -198 Q 60 -214 90 -212" fill="none" stroke="#4F7A0F" stroke-width="4"/>`;
  // faceted body: vertical bands, each split into a lit top and a shaded bottom (low-poly look)
  const tops = [-185, -120, -42, 42, 120, 185], bots = [-200, -150, -50, 50, 150, 200];
  const lit = ['#C94A06', '#E46A10', '#F7892A', '#E46A10', '#C94A06'];
  const dark = ['#A83A04', '#C9590C', '#E2741C', '#C9590C', '#A83A04'];
  let bands = '';
  for (let i = 0; i < 5; i++) {
    bands += `<path d="M ${tops[i]} -170 L ${tops[i + 1]} -170 L ${bots[i + 1]} -5 L ${bots[i]} -5 Z" fill="${lit[i]}"/>`;
    bands += `<path d="M ${bots[i]} -5 L ${bots[i + 1]} -5 L ${bots[i + 1] * 0.82} 160 L ${bots[i] * 0.82} 160 Z" fill="${dark[i]}"/>`;
  }
  bands += `<path d="M -42 -170 L 42 -170 L 30 -120 L -30 -120 Z" fill="#FFB25B" opacity="0.6"/>`;
  if (heat > 0) bands += `<rect x="-210" y="-180" width="420" height="350" fill="#FF1A00" opacity="${(heat * 0.35).toFixed(3)}"/>`;
  s += `<g clip-path="url(#headClip)">${bands}</g>`;
  // facet seams + outline
  for (let i = 1; i < 5; i++) s += `<path d="M ${tops[i]} -165 L ${bots[i]} -5 L ${bots[i] * 0.82} 152" fill="none" stroke="#8A2E00" stroke-width="4" opacity="0.55"/>`;
  s += `<path d="${outline}" fill="none" stroke="#1d0d00" stroke-width="10" stroke-linejoin="round"/>`;
  // carved face: dark cavity behind the glow, then glowing pixels
  let face = '';
  // optional: eyesR gives the right eye its own shape; eyeDX/eyeDY shift the gaze (in head units)
  const eyeRows = blink > 0.5 ? EYES.blink : EYES[eyes];
  const eyeRowsR = blink > 0.5 ? EYES.blink : EYES[o.eyesR || eyes];
  if (!shades) {
    face += pixels(eyeRows, -78 + eyeDX, -30 + eyeDY, false) + pixels(eyeRowsR, 78 + eyeDX, -30 + eyeDY, true);
  }
  face += o.mouthShape ? pixels(o.mouthShape, eyeDX * 0.5, 70, false) : pixelMouth(mouth, 62);
  s += `<g filter="url(#glow)">${face}</g>`;
  // pixel sunglasses ("deal with it"), dropping in from above: shades = 0..1 progress
  if (shades !== null && shades !== undefined) {
    const y = lerp(-420, -34, easeOutCubic(shades));
    const g = ['kkkkkkkkkkkkkkkkkkk', 'kkwwkkkkk.kkwwkkkkk', 'kwwkkkkkk.kwwkkkkkk', '.kkkkkkk...kkkkkkk.'];
    let gl = '';
    g.forEach((row, r) => [...row].forEach((ch, c) => {
      if (ch === '.') return;
      gl += `<rect x="${(c - 9.5) * PX}" y="${y + r * PX}" width="${PX + 0.6}" height="${PX + 0.6}" fill="${ch === 'w' ? '#fff' : '#0b0b0f'}"/>`;
    }));
    s += gl;
  }
  return s;
}

// arm from a shoulder to a hand point, with a gloved hand; point=true adds an index finger aimed along the arm
function arm(sx, sy, hx, hy, bend, point = false) {
  const mx = (sx + hx) / 2 + bend[0], my = (sy + hy) / 2 + bend[1];
  const d = `M ${sx} ${sy} Q ${mx} ${my} ${hx} ${hy}`;
  let s = `<path d="${d}" fill="none" stroke="#0a0608" stroke-width="84" stroke-linecap="round"/>`;
  s += `<path d="${d}" fill="none" stroke="#231a1f" stroke-width="70" stroke-linecap="round"/>`;
  // red cuff lining near the hand
  const cx = lerp(mx, hx, 0.72), cy = lerp(my, hy, 0.72);
  s += `<circle cx="${cx}" cy="${cy}" r="37" fill="#7A1626" stroke="#0a0608" stroke-width="6"/>`;
  if (point) {
    const ang = Math.atan2(hy - my, hx - mx);
    const fx = hx + Math.cos(ang) * 62, fy = hy + Math.sin(ang) * 62;
    s += `<path d="M ${hx} ${hy} L ${fx} ${fy}" stroke="#0a0608" stroke-width="30" stroke-linecap="round"/>`;
    s += `<path d="M ${hx} ${hy} L ${fx} ${fy}" stroke="#2b2b2e" stroke-width="18" stroke-linecap="round"/>`;
  }
  s += `<circle cx="${hx}" cy="${hy}" r="44" fill="#2b2b2e" stroke="#0a0608" stroke-width="8"/>`;
  s += `<ellipse cx="${hx - 12}" cy="${hy - 14}" rx="14" ry="9" fill="#fff" opacity="0.18"/>`;
  // ring with an orange gem
  s += `<rect x="${hx - 6}" y="${hy + 8}" width="34" height="12" rx="5" fill="#C9C9C9" stroke="#0a0608" stroke-width="3"/>`;
  s += `<rect x="${hx + 4}" y="${hy + 4}" width="16" height="16" rx="3" fill="#FF8C1A" stroke="#0a0608" stroke-width="3"/>`;
  return s;
}

// Body (cloak, coat, chest rope) around the head's local frame; head centre is (0,0).
function body(o) {
  const { t, wind = 0 } = o;
  const fl = wind * Math.sin(t * TAU * 1.5) * 26;
  let s = '';
  // cloak: red lining edge, then black outer with gold trim; it flutters with wind
  s += `<path d="M -230 160 Q ${-330 - fl} 520 ${-380 - fl * 1.6} 980 L ${380 + fl * 0.6} 980 Q ${330 + fl * 0.4} 520 230 160 Z" fill="#7A1626" stroke="#0a0608" stroke-width="9" stroke-linejoin="round"/>`;
  s += `<path d="M -212 166 Q ${-300 - fl} 520 ${-340 - fl * 1.6} 980 L ${340 + fl * 0.6} 980 Q ${300 + fl * 0.4} 520 212 166 Z" fill="#1a1216"/>`;
  s += `<path d="M -212 166 Q ${-300 - fl} 520 ${-340 - fl * 1.6} 980" fill="none" stroke="#D4A017" stroke-width="9"/>`;
  s += `<path d="M 212 166 Q ${300 + fl * 0.4} 520 ${340 + fl * 0.6} 980" fill="none" stroke="#D4A017" stroke-width="9"/>`;
  // gold vine embroidery hints on the cloak
  for (const side of [-1, 1]) {
    s += `<path d="M ${side * 262} 420 q ${side * 22} 40 ${side * 6} 80 t ${side * 10} 90 t ${side * 4} 90" fill="none" stroke="#B8860B" stroke-width="6" stroke-linecap="round" opacity="0.8"/>`;
    s += `<ellipse cx="${side * 280}" cy="470" rx="14" ry="7" fill="#B8860B" transform="rotate(${side * 30} ${side * 280} 470)" opacity="0.8"/>`;
  }
  // coat torso
  s += `<path d="M -150 150 L 150 150 Q 232 160 240 230 L 250 980 L -250 980 L -240 230 Q -232 160 -150 150 Z" fill="#231a1f" stroke="#0a0608" stroke-width="9" stroke-linejoin="round"/>`;
  // shoulder seams
  s += `<path d="M -150 156 Q -205 175 -215 240" fill="none" stroke="#3a2c33" stroke-width="6"/><path d="M 150 156 Q 205 175 215 240" fill="none" stroke="#3a2c33" stroke-width="6"/>`;
  // tall regal collar standing up beside the head
  for (const side of [-1, 1]) {
    s += `<path d="M ${side * 95} 160 L ${side * 255} 40 L ${side * 215} 175 Z" fill="#7A1626" stroke="#0a0608" stroke-width="8" stroke-linejoin="round"/>`;
    s += `<path d="M ${side * 120} 160 L ${side * 238} 70 L ${side * 205} 172 Z" fill="#231a1f"/>`;
    s += `<path d="M ${side * 255} 40 L ${side * 215} 175" stroke="#D4A017" stroke-width="6"/>`;
  }
  // open chest
  s += `<path d="M -78 158 L 78 158 L 30 520 L -30 520 Z" fill="#E2A47C" stroke="#0a0608" stroke-width="7" stroke-linejoin="round"/>`;
  s += `<path d="M -30 300 Q 0 318 30 300" fill="none" stroke="#B9785A" stroke-width="5"/>`;
  // crossed red rope (braided look via dashes)
  for (const [a, b] of [[[-66, 178], [26, 470]], [[66, 178], [-26, 470]]]) {
    s += `<path d="M ${a[0]} ${a[1]} L ${b[0]} ${b[1]}" stroke="#0a0608" stroke-width="24" stroke-linecap="round"/>`;
    s += `<path d="M ${a[0]} ${a[1]} L ${b[0]} ${b[1]}" stroke="#A8324A" stroke-width="16" stroke-linecap="round"/>`;
    s += `<path d="M ${a[0]} ${a[1]} L ${b[0]} ${b[1]}" stroke="#E0607A" stroke-width="5" stroke-dasharray="9 9"/>`;
  }
  s += `<circle cx="0" cy="330" r="17" fill="#A8324A" stroke="#0a0608" stroke-width="6"/>`;
  // lapels with gold edge
  s += `<path d="M -78 158 L -30 520" stroke="#D4A017" stroke-width="7"/><path d="M 78 158 L 30 520" stroke="#D4A017" stroke-width="7"/>`;
  // red buttons
  for (const y of [300, 400, 500]) s += `<circle cx="-120" cy="${y}" r="13" fill="#C1121F" stroke="#0a0608" stroke-width="5"/>`;
  return s;
}

// Whole king. o: {t, eyes, mouth, heat, shades, blink, wind, armL:[hx,hy,bend,point], armR:[...], tilt}
function king(o) {
  const L = o.armL || [-285, 580, [-50, 0]], R = o.armR || [285, 580, [50, 0]];
  let s = body(o);
  s += arm(-205, 225, L[0], L[1], L[2], L[3]);
  s += arm(205, 225, R[0], R[1], R[2], R[3]);
  s += `<g transform="rotate(${o.tilt || 0} 0 150)">${pumpkinHead(o)}</g>`;
  // hands that sit in front of the face are redrawn on top
  if (o.handsFront) {
    s += arm(-205, 225, L[0], L[1], L[2], L[3]) + arm(205, 225, R[0], R[1], R[2], R[3]);
  }
  return s;
}

function pixelSweat(t, cx, cy) {
  let s = '';
  [[150, -140, 0], [-170, -90, 0.45], [190, 10, 0.75]].forEach(([x, y, ph]) => {
    const p = (t * 1.3 + ph) % 1, dy = easeInCubic(p) * 110, op = p < 0.8 ? 1 : (1 - p) / 0.2;
    const rows = ['..#..', '.###.', '#####', '#####', '.###.'];
    let d = '';
    rows.forEach((r, i) => [...r].forEach((ch, j) => {
      if (ch === '#') d += `<rect x="${(j - 2.5) * 10}" y="${i * 10}" width="10.5" height="10.5" fill="${(i === 2 && j === 1) || (i === 3 && j === 1) ? '#E0F7FF' : '#48CAE4'}" stroke="#0077B6" stroke-width="1"/>`;
    }));
    s += `<g transform="translate(${cx + x} ${cy + y + dy})" opacity="${op.toFixed(3)}">${d}</g>`;
  });
  return s;
}

// ---------- scenes starring the king ----------
function hook(t) {
  const heat = prog(t, 0.2, 2.6);
  let s = DEFS + `<defs>${KING_DEFS}</defs>` + `<rect width="1080" height="1920" fill="url(#hotBg)"/>` + burst(900, 170, t, '#FFE066', 18, 0.2);
  for (let i = 0; i < 9; i++) {
    const y = 1920 - ((t * 260 + i * 230) % 2070), x = 80 + (i * 131) % 920;
    s += `<path d="M ${x} ${y} q 20 -30 0 -60 t 0 -60 t 0 -60" fill="none" stroke="#FFF3B0" stroke-width="7" stroke-linecap="round" opacity="0.28"/>`;
  }
  // the smug sun (villain cameo) beating down from the top-right
  const sunIn = easeOutBack(prog(t, 0, 0.35));
  s += `<g transform="translate(920 170) scale(${0.5 * sunIn})">` + sun({ t, mood: 'cool', mouth: 0, rayWave: 2 }) + '</g>';
  // thermometer
  const lvl = lerp(0.3, 1, easeOutCubic(prog(t, 0.2, 2.5)));
  const deg = Math.round(lerp(34, 45, easeOutCubic(prog(t, 0.2, 2.5))));
  const tx = 110, top = 760, bot = 1200;
  s += `<g transform="translate(${Math.sin(t * 70) * heat * 3} 0)">`;
  s += `<rect x="${tx - 30}" y="${top - 10}" width="60" height="${bot - top + 20}" rx="30" fill="#fff" stroke="#3a1300" stroke-width="7"/>`;
  s += `<rect x="${tx - 16}" y="${bot - (bot - top) * lvl}" width="32" height="${(bot - top) * lvl}" rx="16" fill="url(#thermoG)"/>`;
  s += `<circle cx="${tx}" cy="${bot + 40}" r="52" fill="#D00000" stroke="#3a1300" stroke-width="7"/>`;
  s += `<text class="cap" x="${tx + 8}" y="${top - 40}" font-size="66" fill="#fff" stroke-width="13">${deg}°</text></g>`;
  // the king, fanning himself with one hand
  const pop = easeOutBack(prog(t, 0, 0.32));
  const shake = heat * 6;
  const kx = 575 + Math.sin(t * 61) * shake, ky = 1080 + Math.cos(t * 53) * shake + (1 - pop) * 700;
  const fan = Math.sin(t * TAU * 3.2);
  s += `<g transform="translate(${kx} ${ky}) scale(1.08)">` + king({
    t, eyes: 'angry', mouth: mouthAt(t), heat, blink: (t > 1.85 && t < 1.97) ? 1 : 0,
    armR: [275 + fan * 40, -40 + fan * 30, [100, 40]], armL: [-285, 580, [-50, 0]], tilt: Math.sin(t * TAU * 1.5) * 2,
  }) + pixelSweat(t, 0, 0) + '</g>';
  for (let i = 0; i < 3; i++) {
    const p = (t * 0.9 + i / 3) % 1, op = heat * Math.sin(p * Math.PI) * 0.75;
    s += `<circle cx="${kx - 90 + i * 90 + Math.sin(p * 6 + i) * 18}" cy="${ky - 290 - p * 160}" r="${26 + p * 34}" fill="#fff" opacity="${op.toFixed(3)}"/>`;
  }
  s += caption(t, 0.1, 500, 400, 140, 'ร้อนขนาดนี้', '#fff', 760, -8);
  s += caption(t, 1.0, 540, 550, 104, 'จะย่างกันให้สุกเลยเหรอ!', '#FFE600', 960, 6);
  const end = prog(t, 2.72, 3.0), z = 1 + easeInCubic(end) * 0.35;
  return `<g transform="translate(540 960) scale(${z}) translate(-540 -960)">${s}</g><rect width="1080" height="1920" fill="#fff" opacity="${(easeInCubic(end) * 0.9).toFixed(3)}"/>`;
}

function cta(t) {
  let s = DEFS + `<defs>${KING_DEFS}</defs>` + `<rect width="1080" height="1920" fill="url(#coolBg)"/>` + burst(560, 1000, t, '#CAF0F8', 18, 0.14);
  for (let i = 0; i < 10; i++) {
    const y = 140 + i * 175, x = ((t * 900 + i * 377) % 1700) - 400;
    s += `<path d="M ${x} ${y} q 120 -24 240 0 t 240 0" fill="none" stroke="#fff" stroke-width="8" stroke-linecap="round" opacity="0.32"/>`;
  }
  const inP = easeOutBack(prog(t, 0, 0.4));
  const kx = lerp(1500, 640, inP), ky = 1010 + Math.sin(t * TAU * 0.9) * 12;
  const point = easeOutCubic(prog(t, 2.05, 2.35));
  const armL = [lerp(-285, -390, point), lerp(580, 400, point), [lerp(-50, -10, point), lerp(0, -70, point)], point > 0.3];
  s += `<g transform="translate(${kx} ${ky}) scale(1.0)">` + king({
    t, eyes: 'happy', mouth: mouthAt(t), shades: prog(t, 0.3, 0.7), wind: 0.5,
    armL, armR: [275, 520, [70, -20]], tilt: Math.sin(t * TAU * 0.9) * 3,
  }) + '</g>';
  s += caption(t, 0.25, 540, 300, 100, 'ใครร้อนจนจะกลายเป็น', '#fff', 960, -6);
  const wob = t > 1.4 ? Math.sin(t * TAU * 2) * 2.5 : 0;
  s += `<g transform="rotate(${wob} 540 450)">` + caption(t, 1.15, 540, 470, 170, 'หมูแดดเดียว', '#FFE600', 960, 10) + '</g>';
  const bp = prog(t, 2.2, 2.5);
  if (bp > 0) {
    const bob = Math.sin(t * TAU * 1.6) * 10;
    s += basket(200, 1500 + bob, 1.05 * easeOutBack(bp));
    s += caption(t, 2.3, 360, 1690, 84, 'พิกัดในตะกร้า!', '#fff', 640, -4);
    const ap = prog(t, 2.5, 2.7);
    if (ap > 0) {
      const k = Math.abs(Math.sin(t * TAU * 1.8)) * 22;
      s += `<g transform="translate(${110 - k * 0.7} ${1770 + k}) rotate(135) scale(${0.85 * easeOutBack(ap)})">
        <path d="M -60 -28 L 20 -28 L 20 -62 L 82 0 L 20 62 L 20 28 L -60 28 Z" fill="#FFE600" stroke="#3a1300" stroke-width="10" stroke-linejoin="round"/></g>`;
    }
  }
  return s;
}

function overlay(t, kind) {
  let s = DEFS + `<defs>${KING_DEFS}</defs>`;
  if (!ALPHA) s += `<rect width="1080" height="1080" fill="#00FF00"/>`;
  const L = 4; // every motion completes whole cycles in L seconds, so the clip loops seamlessly
  const w = (n) => Math.sin((t / L) * TAU * n);
  if (kind === 'chill') {
    for (let i = 0; i < 5; i++) {
      const p = ((t / L) * 2 + i / 5) % 1, x = lerp(-120, 760, p), y = 200 + i * 110;
      const op = (Math.sin(p * Math.PI) * 0.9).toFixed(3);
      s += `<path d="M ${x} ${y} q 70 -22 140 0 t 140 0" fill="none" stroke="#ffffff" stroke-width="14" stroke-linecap="round" opacity="${op}"/>`;
      s += `<path d="M ${x} ${y} q 70 -22 140 0 t 140 0" fill="none" stroke="#0096C7" stroke-width="5" stroke-linecap="round" opacity="${op}"/>`;
    }
    // t*1.5 cycles per second for the cloak = 6 cycles per 4 s loop
    s += `<g transform="translate(${560 + w(2) * 8} ${400 + w(4) * 6}) scale(0.95)">` + king({
      t, eyes: 'happy', mouth: 0, wind: 1, tilt: w(2) * 4,
      armL: [-285, 580, [-50, 0]], armR: [285, 580, [50, 0]],
    }) + '</g>';
  } else {
    const pos = [[170, 200], [910, 240], [150, 700], [930, 690], [540, 90]];
    pos.forEach(([x, y], i) => {
      const sc = Math.max(0, Math.sin((t / L) * TAU * 2 + i * 1.7)) * 1.3;
      s += `<path transform="translate(${x} ${y}) rotate(${(t / L) * 360}) scale(${sc.toFixed(3)})" d="M0 -40 L10 -10 L40 0 L10 10 L0 40 L-10 10 L-40 0 L-10 -10 Z" fill="#FFF3A0" stroke="#E36414" stroke-width="5" stroke-linejoin="round"/>`;
    });
    const bounce = Math.abs(Math.sin((t / L) * TAU * 2)) * -26;
    s += `<g transform="translate(540 ${420 + bounce}) scale(0.95)">` + king({
      t, eyes: 'wow', mouth: 0.6 + 0.4 * Math.max(0, w(2)), blink: (t > 2.6 && t < 2.72) ? 1 : 0,
      armL: [-225, 60, [-120, 70]], armR: [225, 60, [120, 70]], handsFront: true,
    }) + '</g>';
  }
  return s;
}

// Placeholder for real footage: black, with a dim guide (shot number, what to film, the voice line, time bar).
// Everything is dim grey so it is obviously a placeholder; the real clip laid on top hides it.
function slate(t) {
  const esc = (x) => (x || '').replace(/&/g, '&amp;').replace(/</g, '&lt;');
  const n = params.get('n'), of = params.get('of'), title = esc(params.get('title')), line = esc(params.get('line'));
  const left = Math.max(0, S.dur - t);
  let s = `<rect width="1080" height="1920" fill="#000"/>`;
  s += `<text x="60" y="130" font-size="52" fill="#4a4a4a">ช็อต ${n}/${of} · ใส่คลิปสินค้าจริงตรงนี้</text>`;
  s += `<text class="g" x="540" y="900" font-size="78" fill="#6a6a6a" text-anchor="middle" data-max="960">${title}</text>`;
  s += `<foreignObject x="90" y="960" width="900" height="400"><div xmlns="http://www.w3.org/1999/xhtml" style="font:500 44px Kanit,sans-serif;color:#4a4a4a;text-align:center;line-height:1.35">เสียงพากย์: “${line}”</div></foreignObject>`;
  s += `<text x="540" y="1560" font-size="64" fill="#4a4a4a" text-anchor="middle">${left.toFixed(1)} วิ</text>`;
  s += `<rect x="90" y="1610" width="900" height="10" rx="5" fill="#222"/><rect x="90" y="1610" width="${900 * clamp(t / S.dur)}" height="10" rx="5" fill="#555"/>`;
  return s;
}
