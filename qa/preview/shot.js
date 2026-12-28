// node shot.js <html> <outprefix> [widths...]  (Playwright, through qa/lib/browser)
const { launch } = require('../lib/browser');
(async () => {
  const [html, prefix, ...w] = process.argv.slice(2);
  const widths = w.length ? w.map(Number) : [1728, 1366, 1024, 390];
  const b = await launch();
  for (const width of widths) {
    const p = await b.newPage({ viewport: { width, height: 900 } });
    await p.goto('file:///' + require('path').resolve(html).replace(/\\/g, '/'));
    await p.waitForTimeout(500);
    await p.evaluate(async () => { for (let y = 0; y < document.body.scrollHeight; y += 700) { window.scrollTo(0, y); await new Promise((r) => setTimeout(r, 60)); } window.scrollTo(0, 0); await Promise.all([...document.images].map((i) => i.complete ? 1 : new Promise((r) => { i.onload = i.onerror = r; }))); });
    await p.screenshot({ path: `${prefix}-${width}.png`, fullPage: true });
    await p.close();
  }
  await b.close();
})();
