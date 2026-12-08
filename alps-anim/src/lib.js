// Shared helpers. king.js / rig.js / sun.js call these at draw time, so this file loads first.
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const prog = (t, a, b) => clamp((t - a) / (b - a));
const easeOutCubic = (x) => 1 - Math.pow(1 - x, 3);
const easeInCubic = (x) => x * x * x;
const easeInOut = (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
const easeOutBack = (x) => { const c1 = 1.9, c3 = c1 + 1; return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2); };
const TAU = Math.PI * 2;
const lerp = (a, b, x) => a + (b - a) * x;
const pulse = (t, a, b) => Math.sin(prog(t, a, b) * Math.PI);
const f1 = (v) => (Math.round(v * 10) / 10).toString();

// deterministic pseudo-random in [0,1) from an integer seed
const rnd = (i) => { const x = Math.sin(i * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };

const EASE = { lin: (u) => u, io: easeInOut, out: easeOutCubic, in: easeInCubic, back: easeOutBack, hold: (u) => (u < 1 ? 0 : 1) };
// keyframes [[time, value, ease-into-this-key], ...]; values may be numbers or arrays
function track(keys) {
  return (t) => {
    if (t <= keys[0][0]) return keys[0][1];
    for (let i = 1; i < keys.length; i++) {
      if (t <= keys[i][0]) {
        const a = keys[i - 1], b = keys[i], e = EASE[b[2] || 'io']((t - a[0]) / (b[0] - a[0]));
        return Array.isArray(a[1]) ? a[1].map((v, j) => lerp(v, b[1][j], e)) : lerp(a[1], b[1], e);
      }
    }
    return keys[keys.length - 1][1];
  };
}

// colours: '#rrggbb' mix
function hex(c) { return [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)]; }
function mix(a, b, x) {
  const A = hex(a), B = hex(b);
  return '#' + A.map((v, i) => Math.round(lerp(v, B[i], clamp(x))).toString(16).padStart(2, '0')).join('');
}
