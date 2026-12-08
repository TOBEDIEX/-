// Acts 7 and 8 of "The Pumpkin King and the Crate": Newton's 3rd law on ice, and moments on a seesaw.
// Loaded before story.js (which reads DUR7/DUR8); the functions use its drawing kit (lbl, vec, capBar, sky, hills, sideCam, kingR, crateW, minion, emote, dust ...).

// ================= ACT 7 (ice: action and reaction) =================
// King 60 kg and crate 20 kg on frictionless ice. He pushes with 60 N for 0.5 s (shown in slow motion ×0.2).
const ICE = { mK: 60, mC: 20, F: 60, push: 0.5, slow: 0.2, u0: 6.2, xC0: 1.0, reach: 1.0, bankL: -4.6, bankR: 12.4 };
ICE.aC = ICE.F / ICE.mC; ICE.aK = ICE.F / ICE.mK;                    // 3 and 1 m/s²
ICE.vC = ICE.aC * ICE.push; ICE.vK = ICE.aK * ICE.push;              // 1.5 and 0.5 m/s
ICE.u1 = ICE.u0 + ICE.push / ICE.slow;                               // end of the slow-motion push (screen time)
ICE.xC1 = ICE.xC0 + 0.5 * ICE.aC * ICE.push ** 2; ICE.xK1 = ICE.xC0 - ICE.reach - 0.5 * ICE.aK * ICE.push ** 2;
ICE.uHitC = ICE.u1 + (ICE.bankR - 0.5 - ICE.xC1) / ICE.vC;            // crate reaches the right snowbank
ICE.uHitK = ICE.u1 + (ICE.xK1 - (ICE.bankL + 0.3)) / ICE.vK;          // king reaches the left snowbank
const DUR7 = 26;

function iceState(u) {
  // returns positions (m) and velocities of king and crate at screen time u
  const xK0 = ICE.xC0 - ICE.reach;
  if (u < ICE.u0) return { xC: ICE.xC0, xK: Math.min(xK0, lerp(-4, xK0, walkEase(prog(u, 1, 4.5)))), vC: 0, vK: 0, F: 0 };
  if (u < ICE.u1) {
    const q = (u - ICE.u0) * ICE.slow; // physics time inside the push
    return { xC: ICE.xC0 + 0.5 * ICE.aC * q * q, xK: xK0 - 0.5 * ICE.aK * q * q, vC: ICE.aC * q, vK: -ICE.aK * q, F: ICE.F, q };
  }
  const q = u - ICE.u1;
  const xC = Math.min(ICE.xC1 + ICE.vC * q, ICE.bankR - 0.5), xK = Math.max(ICE.xK1 - ICE.vK * q, ICE.bankL + 0.3);
  return { xC, xK, vC: u < ICE.uHitC ? ICE.vC : 0, vK: u < ICE.uHitK ? -ICE.vK : 0, F: 0 };
}

function snowbank(xm, flip = 1) {
  const x = xm * PPM;
  return `<path d="M ${x - 120 * flip} 4 Q ${x - 60 * flip} -110 ${x + 40 * flip} -90 Q ${x + 160 * flip} -150 ${x + 300 * flip} -60 L ${x + 300 * flip} 4 Z" fill="#eef6fb" stroke="#b9d4e4" stroke-width="4"/>`;
}

function actIce(t) {
  const u = t - T7;
  const s0 = iceState(u);
  FX.cv = 0; FX.slow = u > ICE.u0 && u < ICE.u1 ? 1 : 0; // ice: no scrape (sfx.py adds a glide hiss instead)
  const K = s0.xK * PPM, C = s0.xC * PPM;
  // ---- the king ----
  const p = { t, face: 1, d: 0, speed: 0, eyes: 'round', cape: 0.2 };
  let em = null, shake = 0;
  if (u < 4.5) { // shuffles in on the ice, arms out for balance
    const xp = iceState(u - 1 / 60).xK, sp = Math.abs(s0.xK - xp) * 60;
    p.d = s0.xK; p.speed = Math.min(sp, 0.9); p.lean = Math.sin(u * 5) * 9; p.headTilt = -Math.sin(u * 5) * 6;
    p.handN = [260, -820 + Math.sin(u * 5) * 90]; p.handF = [-260, -820 - Math.sin(u * 5) * 90];
    if (u > 2.6 && u < 3.2) { p.feet = [[220, 0, 0], [-60, 0, 0]]; p.lean = -22; p.eyes = 'wow'; em = ['!', pulse(u, 2.6, 3.6)]; } // a slip
  } else if (u < ICE.u1) { // hands on the crate, crouch, push
    const on = easeOutCubic(prog(u, 4.5, 5.0));
    const ext = u > ICE.u0 ? (s0.xC - 0.5 - s0.xK) * PPM / RIG.S : (ICE.reach - 0.5) * PPM / RIG.S; // hands stay on the crate's back face
    const cr = pulse(u, 5.4, ICE.u0 + 0.4);
    p.handN = [lerp(60, ext, on), lerp(-420, -470, on)]; p.handF = [lerp(-20, ext - 10, on), lerp(-420, -450, on)];
    p.hipDY = 120 * cr; p.lean = 18 * on - 6 * cr; p.eyes = u > ICE.u0 ? 'angry' : 'happy';
    p.feet = [[60, 0, 0], [-160, 0, 0]];
    if (u > 4.6 && u < 5.6) em = ['!', pulse(u, 4.6, 5.8)];
  } else { // sliding backwards on the ice, then into the snowbank
    const hitK = u >= ICE.uHitK;
    p.eyes = hitK ? 'tired' : 'wow'; p.feet = [[60, 0, 0], [-140, 0, 0]];
    const fl = Math.sin(u * 9);
    p.handN = [200 + fl * 60, -900 + fl * 80]; p.handF = [-200 - fl * 60, -860 - fl * 80];
    p.lean = 10 + fl * 4; p.cape = 0.4; p.capeLift = 0;
    if (hitK) {
      const sit = easeOutCubic(prog(u, ICE.uHitK, ICE.uHitK + 0.35));
      p.hipDY = 290 * sit; p.lean = -10 * sit; p.feet = [[lerp(60, 300, sit), 0, -10 * sit], [lerp(-140, 230, sit), 0, -10 * sit]];
      p.handN = [lerp(200, 160, sit), lerp(-900, -200, sit)]; p.handF = [lerp(-200, -150, sit), lerp(-860, -160, sit)];
      shake = 5 * pulse(u, ICE.uHitK, ICE.uHitK + 0.3);
      if (u > ICE.uHitK + 0.8 && u < ICE.uHitK + 2.6) { em = ['…', pulse(u, ICE.uHitK + 0.8, ICE.uHitK + 2.6)]; p.headTilt = Math.sin(u * 12) * 8 * (1 - prog(u, ICE.uHitK + 1.6, ICE.uHitK + 2.4)); }
      if (u > ICE.uHitK + 3) { em = ['♪', pulse(u, ICE.uHitK + 3, DUR7 - 1)]; p.eyes = 'happy'; }
    }
  }
  if (u > ICE.uHitC && u < ICE.uHitC + 0.3) shake = Math.max(shake, 3 * pulse(u, ICE.uHitC, ICE.uHitC + 0.3));
  // ---- camera: keep both in frame ----
  const mid = (s0.xK + s0.xC) / 2, spread = s0.xC - s0.xK;
  const cam = { x: lerp(-0.6, mid, prog(u, 4, 6)), z: clamp(16 / (spread + 4), 1.0, 1.7), y: 60 };
  if (u < 4) cam.z = 1.7;
  cam.x += Math.sin(t * 91) * shake / PPM; cam.y += Math.cos(t * 83) * shake;
  // ---- world: ice pond with reflections ----
  let w = `<rect x="-3000" y="0" width="8000" height="700" fill="#bfe3f2"/><rect x="-3000" y="0" width="8000" height="6" fill="#f2fbff"/>`;
  for (let i = -20; i < 50; i++) w += `<path d="M ${i * 160} ${30 + (i % 3) * 22} l 70 0" stroke="#e8f7ff" stroke-width="4" stroke-linecap="round" opacity="0.7"/>`;
  for (let m = -14; m <= 30; m += 7) w += lantern(m + 0.5);
  w += snowbank(ICE.bankL - 0.9, 1) + snowbank(ICE.bankR + 0.1, 1);
  const kingSvg = kingR(K, 0, p), crateSvg = crateW(C, 0, 100, u > ICE.uHitC && u < ICE.uHitC + 0.5 ? Math.sin((u - ICE.uHitC) * 40) * 4 : 0);
  w += `<g transform="scale(1 -1)" opacity="0.18">${kingSvg}${crateW(C, 0, 100, 0).replace(/<text[^]*?<\/text>/, '')}</g>`; // reflections in the ice
  w += crateSvg + kingSvg;
  if (u >= ICE.uHitK) w += dust(K - 40, 0, prog(u, ICE.uHitK, ICE.uHitK + 0.8), 9, 80, '#ffffff');
  if (u >= ICE.uHitC) w += dust(C + 50, -10, prog(u, ICE.uHitC, ICE.uHitC + 0.8), 9, 80, '#ffffff');
  // ---- forces: the action–reaction pair, drawn during the push and held a moment after ----
  const fOp = clamp(prog(u, ICE.u0, ICE.u0 + 0.3) * (1 - prog(u, ICE.u1, ICE.u1 + 0.5)));
  if (fOp > 0) {
    const face = C - 50, len = ICE.F * 2.4;
    w += vec(face, -60, face + len, -60, '#ff9f43', fOp, 7) + lbl(face + len + 14, -70, 'F on crate (by king) 60 N', '#ff9f43', 24, 'start', fOp);
    const hand = K + (ICE.reach - 0.5) * PPM;
    w += vec(hand, -100, hand - len, -100, '#ff9ec7', fOp, 7) + lbl(hand - len - 14, -110, 'F on king (by crate) 60 N', '#ff9ec7', 24, 'end', fOp);
  }
  // ---- velocities after the push ----
  const vOp = clamp(prog(u, ICE.u1, ICE.u1 + 0.4));
  if (vOp > 0) {
    if (s0.vC > 0) w += vec(C, -230, C + s0.vC * 110, -230, '#4dd4ff', vOp, 6) + lbl(C, -256, `v = ${fmt(s0.vC)} m/s  (a was 3 m/s²)`, '#4dd4ff', 28, 'middle', vOp);
    if (s0.vK < 0) w += vec(K, -260, K + s0.vK * 110, -260, '#4dd4ff', vOp, 6) + lbl(K, -286, `v = ${fmt(s0.vK)} m/s  (a was 1 m/s²)`, '#4dd4ff', 28, 'middle', vOp);
  }
  w += lbl(K, -215, 'king 60 kg', '#f4efe6', 26, 'middle', prog(u, 1, 2) * (1 - prog(u, 4.3, 4.8)));
  const [hx, hy] = headW(K, 0, p);
  if (em) w += emote(hx + 70, hy - 70, em[0], em[1]);
  let s = sky(t, cam.x * PPM) + hills(cam.x, t) + sideCam(cam, w);
  if (u > ICE.u0 && u < ICE.u1) {
    const sp = Math.min(prog(u, ICE.u0, ICE.u0 + 0.3), 1 - prog(u, ICE.u1 - 0.3, ICE.u1));
    s += `<rect width="${W}" height="${H}" fill="url(#vign)" opacity="${sp}"/>` + lbl(W - 60, 80, 'SLOW MOTION ×0.2', '#f4efe6', 32, 'end', sp);
  }
  s += lbl(60, 70, "ACTION & REACTION · NEWTON'S 3RD LAW", '#cdbfe6', 30, 'start', clamp(pulse(u, 0.3, 4.8) * 3));
  s += capBar('A frozen pond: almost no friction', '#bfe3f2', clamp(pulse(u, 1.2, 4.4) * 3));
  s += capBar('Equal size, opposite direction, on DIFFERENT objects', '#f4efe6', clamp(pulse(u, ICE.u0 + 0.3, ICE.u1 + 2.6) * 3));
  s += capBar('Same 60 N, different mass: a = F/m → crate 3 m/s², king 1 m/s²', '#4dd4ff', clamp(pulse(u, ICE.u1 + 2.8, ICE.u1 + 6.6) * 3));
  s += capBar('No friction → ΣF = 0 → each keeps sliding at constant velocity', '#8ce99a', clamp(pulse(u, ICE.u1 + 6.8, Math.min(ICE.uHitC, ICE.uHitK) + 0.6) * 3));
  s += `<rect width="${W}" height="${H}" fill="#000" opacity="${Math.max(1 - prog(u, 0, 1), prog(u, DUR7 - 1.2, DUR7))}"/>`;
  return s;
}

// ================= ACT 8 (seesaw: moments and rotational equilibrium) =================
// Plank 6 m on a central pivot 0.5 m high. Minion 200 N sits at 3 m (right). King 600 N sits at 2 m, then shuffles in to 1 m.
const SAW = { half: 3, h: 0.5, wK: 600, wM: 200, wP: 100, dM: 3 };
SAW.max = (Math.asin(SAW.h / SAW.half) * 180) / Math.PI; // 9.6°: an end touches the ground
const DUR8 = 34;
const sawD = (u) => track([[0, 2], [11.2, 2], [13.8, 1, 'io']])(u);      // king's distance from the pivot
// tilt φ (deg, + = left end down)
function sawPhi(u) {
  if (u < 5.6) return -SAW.max;
  if (u < 6.5) return lerp(-SAW.max, SAW.max, easeInCubic(prog(u, 5.6, 6.5)));
  if (u < 13.8) return SAW.max;
  if (u < 16) { const q = prog(u, 13.8, 16); return SAW.max * (1 - easeInOut(q)) + Math.sin(q * Math.PI * 3) * 2.5 * (1 - q) * q * 4; }
  if (u < 26) return 0;
  return Math.sin((u - 26) * 2.2) * 3 * prog(u, 26, 27); // gentle play at the end
}

function actSeesaw(t) {
  const u = t - T8, phi = sawPhi(u), d = sawD(u);
  FX.cv = 0; FX.slow = 0;
  const pivY = -SAW.h * PPM, P = (dm) => { const r = (phi * Math.PI) / 180; return [-dm * Math.cos(r) * PPM, pivY + dm * Math.sin(r) * PPM]; }; // point on the plank's top at dm m left of the pivot (negative = right)
  // ---- the king: walks in, hops on at 2 m, slams down, thinks, shuffles in to 1 m ----
  const seated = u >= 5.2;
  let K, KY, p = { t, face: 1, d: 0, speed: 0, eyes: 'happy' }, em = null, shake = 0, rot = 0;
  if (!seated) {
    const xk = lerp(-7, -2.25, walkEase(prog(u, 1, 4.4)));
    K = xk * PPM; KY = 0; p.d = xk; p.speed = u > 1 && u < 4.4 ? 1.3 : 0;
    if (u > 4.4) { const h = pulse(u, 4.6, 5.2), c = pulse(u, 4.4, 4.7); p.squash = 1 - c * 0.12 + h * 0.08; p.hop = h * 50; p.eyes = 'happy'; }
  } else {
    const [sx, sy] = P(d);
    K = sx; KY = sy + 11; rot = -phi;
    p.hipDY = 300; p.feet = [[220, 40, -20], [170, 50, -20]]; p.handN = [90, -170]; p.handF = [30, -170]; p.rot = rot; p.lean = -4;
    if (u < 6.6) { p.eyes = 'wow'; em = ['!', pulse(u, 5.6, 6.8)]; }
    shake = 6 * pulse(u, 6.45, 6.75);
    if (u > 8.5 && u < 11.2) { p.eyes = 'round'; em = ['?', pulse(u, 8.6, 11)]; p.handN = [70, -650]; p.eyeDY = -10; }
    if (u > 11.2 && u < 13.8) { p.eyes = 'squint'; p.hipDX = Math.sin(u * 30) * 10; }
    if (u > 15.5) { p.eyes = 'happy'; if (u > 16 && u < 18) em = ['!', pulse(u, 16, 18)]; }
    if (u > 26) { em = ['♪', pulse(u, 26.5, 31)]; }
  }
  // ---- the minion on the right end ----
  const [mx, my] = P(-SAW.dM);
  const launched = pulse(u, 6.3, 7.4);
  const mSvg = minion(mx, my - 12 - launched * 70, 0.6, { flip: true, lean: phi * 0.8, eyes: u > 6.3 && u < 9 ? 'x' : u > 15.5 ? '>' : 'o' });
  // ---- camera ----
  const cam = { x: lerp(-2.5, 0, prog(u, 3.5, 6)), z: track([[0, 1.7], [4, 1.5], [6, 1.25], [16, 1.25], [18, 1.15]])(u), y: 20 };
  cam.x += Math.sin(t * 91) * shake / PPM; cam.y += Math.cos(t * 83) * shake;
  // ---- world ----
  let w = sideGround(-30, 30);
  for (let m = -14; m <= 30; m += 7) w += lantern(m + 0.5);
  // pivot and plank (plank drawn in its own rotated frame)
  w += `<path d="M -40 0 L 0 ${pivY} L 40 0 Z" fill="#6c5a8e" stroke="#2b2238" stroke-width="5" stroke-linejoin="round"/>`;
  w += `<g transform="translate(0 ${pivY}) rotate(${-phi})"><rect x="${-SAW.half * PPM}" y="-12" width="${2 * SAW.half * PPM}" height="14" rx="4" fill="#c58b4e" stroke="#5a3514" stroke-width="4"/>
    ${[-1, 1].map((sd) => `<rect x="${sd * (SAW.half * PPM - 28) - 6}" y="-40" width="12" height="30" rx="4" fill="#8a5a2e"/>`).join('')}</g>`;
  w += kingR(K, KY, p) + mSvg;
  if (u > 6.4) w += dust(P(SAW.half)[0], 0, prog(u, 6.45, 7.2), 7, 60);
  // ---- forces and moments ----
  const fOp = clamp(prog(u, 6.9, 7.5));
  if (fOp > 0) {
    const [kx2, ky2] = P(d), [mx2, my2] = P(-SAW.dM);
    const L = 0.18; // px per newton
    const dd = Math.round(d * 10) / 10;
    w += vec(kx2, ky2 - 10, kx2, ky2 - 10 + SAW.wK * L, '#c77dff', fOp, 7) + lbl(kx2 - 16, ky2 + SAW.wK * L - 10, 'king 600 N', '#c77dff', 24, 'end', fOp);
    w += vec(mx2, my2 - 10, mx2, my2 - 10 + SAW.wM * L, '#c77dff', fOp, 7) + lbl(mx2 + 16, my2 + SAW.wM * L - 10, 'minion 200 N', '#c77dff', 24, 'start', fOp);
    // lever arms measured horizontally from the pivot
    const armY = 120;
    w += `<g opacity="${fOp}"><line x1="0" y1="${armY}" x2="${kx2}" y2="${armY}" stroke="#ffd43b" stroke-width="3"/><line x1="0" y1="${armY}" x2="${mx2}" y2="${armY}" stroke="#ffd43b" stroke-width="3"/>
      <line x1="0" y1="${armY - 12}" x2="0" y2="${armY + 12}" stroke="#ffd43b" stroke-width="3"/><line x1="${kx2}" y1="${armY - 12}" x2="${kx2}" y2="${armY + 12}" stroke="#ffd43b" stroke-width="3"/><line x1="${mx2}" y1="${armY - 12}" x2="${mx2}" y2="${armY + 12}" stroke="#ffd43b" stroke-width="3"/></g>`;
    w += lbl(kx2 / 2, armY + 34, `d = ${fmt(dd)} m`, '#8a6d00', 22, 'middle', fOp).replace('stroke:#0b0816', 'stroke:#cfc8bb');
    w += lbl(mx2 / 2, armY + 34, 'd = 3.0 m', '#8a6d00', 22, 'middle', fOp).replace('stroke:#0b0816', 'stroke:#cfc8bb');
    const mL = SAW.wK * dd, mR = SAW.wM * SAW.dM;
    const col = Math.abs(mL - mR) < 1 ? '#8ce99a' : '#ffd43b';
    w += lbl(-160, -330, `600 N × ${fmt(dd)} m = ${Math.round(mL)} N·m`, Math.abs(mL - mR) < 1 ? '#8ce99a' : '#ff9f43', 28, 'end', fOp);
    w += lbl(160, -330, `200 N × 3 m = ${mR} N·m`, Math.abs(mL - mR) < 1 ? '#8ce99a' : '#4dd4ff', 28, 'start', fOp);
    w += lbl(0, -330, Math.abs(mL - mR) < 1 ? '=' : mL > mR ? '>' : '<', col, 40, 'middle', fOp);
    // turning arrows
    if (mL - mR > 1) w += `<path d="M -90 ${pivY - 90} A 110 110 0 0 0 -150 ${pivY + 20}" fill="none" stroke="#ff9f43" stroke-width="6" opacity="${fOp}"/><path d="M -150 ${pivY + 20} l -10 -26 l 26 8 Z" fill="#ff9f43" opacity="${fOp}"/>`;
  }
  // pivot support and the plank's own weight at its centre (shown once it is balanced)
  const bOp = clamp(prog(u, 17, 17.6)) * (1 - prog(u, 25.5, 26.2));
  if (bOp > 0) {
    w += vec(70, pivY + 900 * 0.18, 70, pivY + 4, '#74c0fc', bOp, 8) + lbl(90, pivY + 900 * 0.18, 'pivot pushes up 900 N', '#74c0fc', 24, 'start', bOp);
    w += `<circle cx="0" cy="${pivY - 6}" r="10" fill="#ffd43b" stroke="#0b0816" stroke-width="3" opacity="${bOp}"/>` + vec(0, pivY - 6, 0, pivY - 6 + 100 * 0.18 + 30, '#c77dff', bOp, 6);
    w += `<line x1="8" y1="${pivY - 14}" x2="40" y2="${pivY - 120}" stroke="#c77dff" stroke-width="3" opacity="${bOp}"/>` + lbl(46, pivY - 126, 'plank 100 N at its centre of gravity', '#c77dff', 24, 'start', bOp);
  }
  const [hx, hy] = headW(K, KY, p);
  if (em) w += emote(hx + 70, hy - 70, em[0], em[1]);
  let s = sky(t, cam.x * PPM) + hills(cam.x, t) + sideCam(cam, w);
  s += lbl(60, 70, 'TURNING EFFECT · MOMENTS', '#cdbfe6', 30, 'start', clamp(pulse(u, 0.3, 4.8) * 3));
  s += capBar('Moment (turning effect) = force × perpendicular distance from the pivot', '#ffd43b', clamp(pulse(u, 7.2, 11) * 3));
  s += capBar('Bigger moment on the left → the seesaw turns', '#ff9f43', clamp(pulse(u, 11, 13.8) * 3));
  s += capBar('600 × 1 = 200 × 3 → ΣM = 0 → no turning (rotational equilibrium)', '#8ce99a', clamp(pulse(u, 14.2, 17.2) * 3));
  s += capBar('And ΣF = 0: 900 N up = 600 + 200 + 100 N down → full equilibrium', '#74c0fc', clamp(pulse(u, 17.4, 21.6) * 3));
  s += capBar('Uniform plank: weight acts at its middle (centre of gravity) → over the pivot → no moment', '#c77dff', clamp(pulse(u, 21.8, 25.8) * 3));
  s += `<rect width="${W}" height="${H}" fill="#000" opacity="${Math.max(1 - prog(u, 0, 1), prog(u, DUR8 - 1.2, DUR8))}"/>`;
  return s;
}
