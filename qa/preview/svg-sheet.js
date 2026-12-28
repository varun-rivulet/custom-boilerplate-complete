// Usage (from qa/): node preview/svg-sheet.js <folder with SVG files> <out.png>
// Draws every SVG of the folder on a grey and a white tile with its file name, so a lost mask or clip path
// (black blocks, missing parts) is seen by eye before the file is uploaded.
const { launch } = require('../lib/browser');
const fs = require('fs'), path = require('path');
(async () => {
  const [dir, out] = process.argv.slice(2);
  const files = fs.readdirSync(dir).filter(f => /\.svg$/i.test(f));
  const tile = f => `<figure style="margin:0;padding:12px;width:300px"><div style="background:#fff"><img src="file:///${path.resolve(dir, f).replace(/\\/g, '/')}" style="width:100%;height:120px;object-fit:contain"></div><div style="margin-top:6px;background:#bbb"><img src="file:///${path.resolve(dir, f).replace(/\\/g, '/')}" style="width:100%;height:120px;object-fit:contain"></div><figcaption style="font:12px sans-serif">${f}</figcaption></figure>`;
  const b = await launch();
  const p = await b.newPage({ viewport: { width: 1000, height: 400 } });
  const html = path.resolve(path.dirname(out), '_svg-sheet.html');
  fs.writeFileSync(html, `<body style="margin:0;display:flex;flex-wrap:wrap">${files.map(tile).join('')}</body>`);
  await p.goto('file:///' + html.replace(/\\/g, '/'));
  await p.waitForTimeout(800);
  await p.screenshot({ path: out, fullPage: true });
  fs.unlinkSync(html);
  await b.close();
})();
