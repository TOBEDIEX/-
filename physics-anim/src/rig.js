// Side-view rig of the Pumpkin King for the physics film.
// The look follows king.js (faceted pumpkin head, black coat with gold trim and red buttons, cloak with red lining),
// turned to a 3/4 profile so he can walk, run, push and pull with real legs and arms.
// Local units: feet on y = 0, facing +x, head centre at y = -955. RIG.S converts local units to world px.
// Depends on king.js (pumpkinHead) and the helpers in story.js (clamp, lerp, easeInOut, TAU).

const RIG = { S: 0.165, hipY: -440, thigh: 230, shin: 222, sh: [8, -760], upper: 190, fore: 178, headY: -965 };
const M2L = 100 / RIG.S; // metres -> local units (world is 100 px per metre)

// two-bone IK: from joint a toward target t; bend = +1 bends the middle joint toward +x when pointing down
function ik2(ax, ay, tx, ty, l1, l2, bend) {
  let dx = tx - ax, dy = ty - ay, d = Math.hypot(dx, dy);
  const maxd = l1 + l2 - 0.5;
  if (d > maxd) { tx = ax + (dx / d) * maxd; ty = ay + (dy / d) * maxd; dx = tx - ax; dy = ty - ay; d = maxd; }
  d = Math.max(d, Math.abs(l1 - l2) + 1);
  const a = Math.acos(clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1));
  const ang = Math.atan2(dy, dx) - bend * a;
  return [ax + Math.cos(ang) * l1, ay + Math.sin(ang) * l1, tx, ty];
}

const rotP = (x, y, cx, cy, deg) => {
  const r = (deg * Math.PI) / 180, c = Math.cos(r), s = Math.sin(r);
  return [cx + (x - cx) * c - (y - cy) * s, cy + (x - cx) * s + (y - cy) * c];
};

// procedural gait. d = metres travelled along the facing direction (may go backwards), speed = |v| in m/s.
// Feet are planted during stance, so they never slide on the ground.
function gait(d, speed) {
  const run = clamp((speed - 1.7) / 1.3);
  const amt = clamp(speed / 0.35);
  const L = lerp(0.5, 0.95, run);                       // step length (m)
  const H = lerp(70, 150, run);                          // foot lift (local)
  const feet = [], swing = [];
  for (const off of [0, 0.5]) {
    const u = (((d / (2 * L) + off) % 1) + 1) % 1;
    let rel, lift = 0, ang = 0;
    if (u < 0.5) { rel = L / 2 - (u / 0.5) * L; ang = u > 0.38 ? ((u - 0.38) / 0.12) * 18 : 0; }
    else { const s = (u - 0.5) / 0.5; rel = -L / 2 + easeInOut(s) * L; lift = Math.sin(Math.PI * s) * H; ang = lerp(24, -16, s); }
    const stand = off === 0 ? 0.07 : -0.07;
    feet.push([lerp(stand, rel, amt) * M2L, -lift * amt, ang * amt]);
    swing.push(rel);
  }
  const ph = (2 * d) / L * Math.PI;
  return {
    feet,
    hipDY: (Math.cos(ph) * lerp(16, 34, run) - lerp(0, 40, run)) * amt, // lowest at contact; runs lower
    lean: lerp(3, 15, run) * amt,
    // hands swing opposite to the feet (near arm with the far leg)
    hands: [0, 1].map((i) => [RIG.sh[0] - swing[1 - i] * M2L * lerp(0.55, 0.8, run) + lerp(10, 60, run) * amt, RIG.sh[1] + lerp(330, 250, run * amt)]),
    elbow: run * amt,
  };
}

function rigLeg(hx, hy, f, near) {
  const [kx, ky, ax, ay] = ik2(hx, hy, f[0], f[1] - 40, RIG.thigh, RIG.shin, 1);
  const col = near ? '#231a1f' : '#140d12';
  let s = `<path d="M ${hx} ${hy} L ${kx} ${ky} L ${ax} ${ay}" fill="none" stroke="#0a0608" stroke-width="86" stroke-linecap="round" stroke-linejoin="round"/>`;
  s += `<path d="M ${hx} ${hy} L ${kx} ${ky} L ${ax} ${ay}" fill="none" stroke="${col}" stroke-width="70" stroke-linecap="round" stroke-linejoin="round"/>`;
  // boot in profile, toe forward, rotated by the foot angle about the ankle
  s += `<g transform="translate(${ax} ${ay}) rotate(${f[2] || 0})"><path d="M -52 -30 L 26 -30 Q 40 -4 92 6 Q 104 24 92 40 L -56 40 Z" fill="${near ? '#17101a' : '#0f0a10'}" stroke="#000" stroke-width="9" stroke-linejoin="round"/>
    <rect x="-36" y="-22" width="40" height="16" rx="3" fill="none" stroke="#D4A017" stroke-width="6"/></g>`;
  return s;
}

function rigArm(sx, sy, hx, hy, near, elbowUp = 0) {
  const [ex, ey, tx, ty] = ik2(sx, sy, hx, hy, RIG.upper, RIG.fore, -1 + elbowUp * 0);
  const col = near ? '#2a1f25' : '#18111a';
  let s = `<path d="M ${sx} ${sy} L ${ex} ${ey} L ${tx} ${ty}" fill="none" stroke="#0a0608" stroke-width="80" stroke-linecap="round" stroke-linejoin="round"/>`;
  s += `<path d="M ${sx} ${sy} L ${ex} ${ey} L ${tx} ${ty}" fill="none" stroke="${col}" stroke-width="64" stroke-linecap="round" stroke-linejoin="round"/>`;
  const cx = lerp(ex, tx, 0.72), cy = lerp(ey, ty, 0.72);
  s += `<circle cx="${cx}" cy="${cy}" r="34" fill="#7A1626" stroke="#0a0608" stroke-width="6"/>`;
  s += `<circle cx="${tx}" cy="${ty}" r="42" fill="${near ? '#2b2b2e' : '#1d1d20'}" stroke="#0a0608" stroke-width="8"/>`;
  if (near) s += `<rect x="${tx - 4}" y="${ty + 6}" width="18" height="16" rx="3" fill="#FF8C1A" stroke="#0a0608" stroke-width="3"/>`;
  return s;
}

// cloak hanging from the back of the shoulders; trail 0..1 streams it backwards, t drives the flutter
function rigCape(trail, t, lift = 0) {
  const fl = Math.sin(t * 9) * 30 * (0.3 + trail), fl2 = Math.sin(t * 9 - 1.2) * 40 * (0.3 + trail);
  const bx = -150 - trail * 300 + Math.sin(t * 7) * 20 * trail, by = -60 - trail * 210 - lift + Math.sin(t * 11) * 25 * trail;
  const top = [-80, -800], top2 = [-20, -790];
  const p = (dx) => `M ${top[0] + dx} ${top[1]} Q ${-190 - trail * 200 + fl + dx} ${-420 - trail * 120} ${bx + fl2 + dx} ${by} Q ${bx + 60 + dx} ${by + 50 + fl * 0.4} ${bx + 150 + fl2 * 0.6 + dx} ${by + 20 + trail * 90} Q ${-60 - trail * 60 + fl * 0.5} ${-380} ${top2[0]} ${top2[1]} Z`;
  let s = `<path d="${p(0)}" fill="#7A1626" stroke="#0a0608" stroke-width="9" stroke-linejoin="round"/>`;
  s += `<path d="${p(14)}" fill="#1a1216"/>`;
  s += `<path d="M ${top[0] + 14} ${top[1]} Q ${-190 - trail * 200 + fl + 14} ${-420 - trail * 120} ${bx + fl2 + 14} ${by}" fill="none" stroke="#D4A017" stroke-width="8"/>`;
  return s;
}

function rigTorso() {
  let s = `<path d="M -112 -808 Q 30 -830 118 -800 Q 150 -700 140 -560 L 156 -300 Q 20 -284 -128 -300 L -128 -560 Q -140 -700 -112 -808 Z" fill="#231a1f" stroke="#0a0608" stroke-width="9" stroke-linejoin="round"/>`;
  s += `<path d="M 118 -800 Q 150 -700 140 -560 L 156 -300" fill="none" stroke="#D4A017" stroke-width="8"/>`;
  s += `<path d="M -128 -300 Q 20 -284 156 -300" fill="none" stroke="#D4A017" stroke-width="7"/>`;
  // chest: a sliver of skin and the crossed red rope seen from the side
  s += `<path d="M 70 -800 L 122 -790 L 112 -640 Z" fill="#E2A47C" stroke="#0a0608" stroke-width="5"/>`;
  s += `<path d="M 100 -790 L -60 -470" stroke="#0a0608" stroke-width="24" stroke-linecap="round"/><path d="M 100 -790 L -60 -470" stroke="#A8324A" stroke-width="15" stroke-linecap="round"/><path d="M 100 -790 L -60 -470" stroke="#E0607A" stroke-width="5" stroke-dasharray="9 9"/>`;
  for (const y of [-620, -530, -440]) s += `<circle cx="112" cy="${y}" r="13" fill="#C1121F" stroke="#0a0608" stroke-width="5"/>`;
  return s;
}

function rigCollar() {
  return `<path d="M -40 -800 L -200 -1000 L -110 -790 Z" fill="#7A1626" stroke="#0a0608" stroke-width="8" stroke-linejoin="round"/><path d="M -200 -1000 L -110 -790" stroke="#D4A017" stroke-width="6"/>`;
}

// p: { face (+1 right / -1 left), d (m), speed (m/s), lean, squash (sy), hop (world px), hipDY,
//      feet: [[x,y,ang],[x,y,ang]] (near, far; local), hands: [[x,y],[x,y]] (near, far; local, unrotated),
//      eyes, eyesR, mouth, mouthShape, heat, blink, eyeDX, eyeDY, headTilt, cape (trail 0..1), capeLift, t, front: [svg drawn between far and near arm] }
function kingR(x, y, p) {
  const g = gait(p.d || 0, p.speed || 0);
  const feet = p.feet || g.feet;
  const lean = (p.lean ?? 0) + (p.feet ? 0 : g.lean);
  const hip = [p.hipDX || 0, RIG.hipY + (p.hipDY ?? 0) + (p.feet ? 0 : g.hipDY)];
  const sy = p.squash || 1, sx = 1 / Math.sqrt(sy);
  const sh = rotP(RIG.sh[0], RIG.sh[1] + hip[1] - RIG.hipY, hip[0], hip[1], lean);
  const shF = rotP(RIG.sh[0] - 40, RIG.sh[1] + hip[1] - RIG.hipY + 6, hip[0], hip[1], lean);
  if (window.FX) { const Ls = lerp(0.5, 0.95, clamp(((p.speed || 0) - 1.7) / 1.3)); FX.k.push([Math.PI * ((p.d || 0) / Ls), (p.speed || 0) > 0.35 && !p.feet ? 1 : 0]); } // footstep probe for sfx.py
  const hb = p.hands || g.hands, hands = [p.handN || hb[0], p.handF || hb[1]];
  const t = p.t || 0;
  let s = '';
  // torso group rotates about the hip
  const tor = (inner) => `<g transform="translate(${hip[0]} ${hip[1] - RIG.hipY}) rotate(${lean} 0 ${RIG.hipY})">${inner}</g>`;
  s += tor(rigCape(p.cape ?? clamp((p.speed || 0) / 3.2), t, (p.capeLift || 0) + Math.max(0, hip[1] - RIG.hipY) * 0.95)); // cape hem stays off the ground when he crouches
  s += rigArm(shF[0], shF[1], hands[1][0], hands[1][1], false);
  s += rigLeg(hip[0] - 20, hip[1], feet[1], false);
  s += rigLeg(hip[0] + 20, hip[1], feet[0], true);
  const head = `<g transform="translate(14 ${RIG.headY}) rotate(${(p.headTilt || 0) - lean * 0.35}) scale(0.98)">${pumpkinHead({ t, eyes: p.eyes || 'happy', eyesR: p.eyesR, mouth: p.mouth || 0, mouthShape: p.mouthShape, heat: p.heat || 0, blink: p.blink || 0, eyeDX: 66 + (p.eyeDX || 0), eyeDY: p.eyeDY || 0 })}</g>`;
  s += tor(rigTorso() + rigCollar() + head);
  if (p.front) s += p.front;
  s += rigArm(sh[0], sh[1], hands[0][0], hands[0][1], true);
  return `<g transform="translate(${x} ${y - (p.hop || 0)}) rotate(${(p.rot || 0) * (p.face || 1)}) scale(${RIG.S * (p.face || 1) * sx} ${RIG.S * sy})">${s}</g>`;
}

// world px <-> rig local (ignores squash), for aiming hands at things in the world
const toRig = (kx, ky, face, wx, wy) => [((wx - kx) * (face || 1)) / RIG.S, (wy - ky) / RIG.S];
// a point of the rig (local, after lean about the hip) in world px
const rigToWorld = (kx, ky, face, lx, ly, lean = 0) => { const [rx, ry] = rotP(lx, ly, 0, RIG.hipY, lean); return [kx + rx * RIG.S * (face || 1), ky + ry * RIG.S]; };
