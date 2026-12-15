// Render 1920x1080 transparent overlay PNGs (subtitles, title, location plates,
// chapter badge, name plates) with real Thai text shaping (Chromium).
//   node overlays.js <spec.json> <out_dir>
// spec: [{ "name": "sub_001", "kind": "sub|title|place|chapter|name", "text": "...", "sub": "..." }]
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const spec = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
const outDir = process.argv[3];
fs.mkdirSync(outDir, { recursive: true });

const CSS = `
body{margin:0;width:1920px;height:1080px;background:transparent;overflow:hidden;
     font-family:'Waree','Loma',sans-serif}
.sub{position:absolute;left:180px;right:180px;bottom:62px;text-align:center;color:#fff;
     font-size:54px;font-weight:700;letter-spacing:.5px;line-height:1.35;
     -webkit-text-stroke:9px #1b1424;paint-order:stroke fill;
     text-shadow:0 4px 10px rgba(0,0,0,.55)}
.place{position:absolute;right:70px;top:58px;padding:14px 34px 18px;
     background:linear-gradient(#2a1d14,#140d09);color:#f6e3b0;font-size:44px;font-weight:700;
     border:3px solid #d9a441;box-shadow:0 0 0 6px #140d09,0 0 0 8px #d9a441,0 10px 30px rgba(0,0,0,.6)}
.place small{font-size:30px;color:#d9b97a;font-weight:400;margin-left:14px}
.chapter{position:absolute;left:58px;top:46px;width:200px;text-align:center;
     background:#fbf3e2;border-radius:16px;box-shadow:0 8px 20px rgba(0,0,0,.45);overflow:hidden}
.chapter .top{background:#c8332c;color:#fff;font-size:30px;font-weight:700;padding:6px 0 8px}
.chapter .num{font-family:'Kinnari',serif;font-size:72px;font-weight:700;color:#2a1d14;line-height:1.1}
.chapter .bot{font-size:26px;color:#5a4636;padding-bottom:12px}
.name{position:absolute;right:90px;top:70px;padding:18px 44px 22px;text-align:center;
     background:#120c08;border:3px solid #f6e3b0;outline:3px solid #120c08;
     box-shadow:0 0 0 9px #f6e3b0, 0 12px 30px rgba(0,0,0,.6);color:#f6e3b0}
.name b{display:block;font-family:'Kinnari',serif;font-size:64px;line-height:1.15}
.name span{font-size:28px;color:#cbb88d}
.title{position:absolute;left:0;right:0;top:330px;text-align:center}
.title b{font-family:'Kinnari',serif;font-size:250px;font-weight:700;line-height:1.1;
     background:linear-gradient(#fff8d2,#f7d264 38%,#d58f1c 62%,#8a4c0b);
     -webkit-background-clip:text;color:transparent;
     -webkit-text-stroke:3px #3a1f06;filter:drop-shadow(0 0 26px rgba(255,150,40,.75)) drop-shadow(0 10px 12px rgba(0,0,0,.7))}
.title span{display:block;font-size:46px;color:#f6e3b0;letter-spacing:2px;margin-top:10px;
     -webkit-text-stroke:6px #1b1006;paint-order:stroke fill}
`;

function html(o) {
  const t = o.text || '', s = o.sub || '';
  switch (o.kind) {
    case 'sub': return `<div class="sub">${t}</div>`;
    case 'place': return `<div class="place">${t}${s ? `<small>${s}</small>` : ''}</div>`;
    case 'chapter': return `<div class="chapter"><div class="top">${o.top || 'ตอนที่'}</div><div class="num">${t}</div><div class="bot">${s}</div></div>`;
    case 'name': return `<div class="name"><b>${t}</b>${s ? `<span>— ${s} —</span>` : ''}</div>`;
    case 'title': return `<div class="title"><b>${t}</b>${s ? `<span>${s}</span>` : ''}</div>`;
  }
  throw new Error('unknown kind ' + o.kind);
}

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  for (const o of spec) {
    await page.setContent(`<html><head><style>${CSS}</style></head><body>${html(o)}</body></html>`);
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ path: path.join(outDir, o.name + '.png'), omitBackground: true });
  }
  await browser.close();
  console.log('overlays', spec.length);
})();
