// Render hanuman.svg with Chromium.
//   node render_parts.js preview <out.png> [scale]   -> default pose composite
//   node render_parts.js parts <outdir> [scale]      -> one full-canvas PNG per part
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const ART = path.join(__dirname, '..', 'art');
const mode = process.argv[2];
const out = process.argv[3];
const scale = parseFloat(process.argv[4] || (mode === 'parts' ? '3' : '1'));
const svg = fs.readFileSync(path.join(ART, 'hanuman.svg'), 'utf8');
const rig = JSON.parse(fs.readFileSync(path.join(ART, 'rig.json'), 'utf8'));
const [W, H] = rig.canvas;

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: scale });
  await page.setContent(`<html><body style="margin:0;background:transparent">${svg}</body></html>`);
  const setVisible = async (names) => {
    await page.evaluate((names) => {
      document.querySelectorAll('g[id^="part_"]').forEach(g => {
        g.style.display = names.includes(g.id.slice(5)) ? '' : 'none';
      });
    }, names);
  };
  if (mode === 'preview') {
    const def = rig.parts.filter(p => !p.switch || p.switch[1] === 0).map(p => p.name);
    const extra = (process.argv[5] || '').split(',').filter(Boolean);
    await setVisible(def.filter(n => !n.startsWith('mouth_') || extra.length === 0).concat(extra));
    await page.screenshot({ path: out, omitBackground: true });
  } else {
    fs.mkdirSync(out, { recursive: true });
    for (const p of rig.parts) {
      await setVisible([p.name]);
      await page.screenshot({ path: path.join(out, p.name + '.png'), omitBackground: true });
      process.stdout.write(p.name + ' ');
    }
  }
  await browser.close();
})();
