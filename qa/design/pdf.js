const fs = require('fs');
const path = require('path');
const { DesignError } = require('./util');

const ORIGIN = 'http://design-qa.local';
const PDFJS = path.dirname(require.resolve('pdfjs-dist/package.json'));
const WEIGHTS = [['thin|hairline', 100], ['extra-?light|ultra-?light', 200], ['semi-?bold|demi-?bold|demi', 600], ['extra-?bold|ultra-?bold|heavy', 800], ['black', 900], ['light', 300], ['medium', 500], ['bold', 700], ['regular|book|normal|roman', 400]];

const fontInfo = (name) => {
  const clean = String(name || '').replace(/^[A-Z]{6}\+/, '');
  const [family, ...rest] = clean.split('-');
  const style = rest.join('-');
  const hit = WEIGHTS.find(([re]) => new RegExp(re, 'i').test(style));
  return { family: family || null, weight: hit ? hit[1] : null };
};

const openTools = async (browser) => {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const files = new Map();
  await page.route(`${ORIGIN}/**`, (route) => {
    const p = decodeURIComponent(new URL(route.request().url()).pathname);
    if (p === '/') return route.fulfill({ contentType: 'text/html', body: '<!doctype html><title>design-qa</title>' });
    if (p.startsWith('/files/')) return files.has(p) ? route.fulfill({ body: fs.readFileSync(files.get(p)) }) : route.abort();
    const file = path.join(PDFJS, p);
    if (!file.startsWith(PDFJS + path.sep) || !fs.existsSync(file)) return route.fulfill({ status: 404, body: '' });
    return route.fulfill({ contentType: /\.mjs$/.test(file) ? 'text/javascript' : /\.wasm$/.test(file) ? 'application/wasm' : 'application/octet-stream', body: fs.readFileSync(file) });
  });
  await page.goto(`${ORIGIN}/`);
  const share = (file) => { const key = `/files/${files.size}${path.extname(file)}`; files.set(key, file); return ORIGIN + key; };
  return { page, share };
};

const sampleInPage = () => {
  window.__sample = (ctx, regions, scale) => regions.map((r) => {
    const x = Math.max(0, Math.floor(r.x * scale));
    const y = Math.max(0, Math.floor(r.y * scale));
    const w = Math.min(ctx.canvas.width - x, Math.ceil(r.w * scale));
    const h = Math.min(ctx.canvas.height - y, Math.ceil(r.h * scale));
    if (w < 2 || h < 2) return null;
    const data = ctx.getImageData(x, y, w, h).data;
    const counts = new Map();
    for (let i = 0; i < data.length; i += 4) { const k = (data[i] << 16) | (data[i + 1] << 8) | data[i + 2]; counts.set(k, (counts.get(k) || 0) + 1); }
    const list = [...counts].sort((a, b) => b[1] - a[1]);
    const total = data.length / 4;
    const rgb = (k) => [k >> 16, (k >> 8) & 255, k & 255];
    const bg = rgb(list[0][0]);
    if (list[0][1] / total < 0.35) return { bg: null, fg: null };
    const far = (k) => rgb(k).reduce((s, v, i) => s + Math.abs(v - bg[i]), 0);
    const strong = list.slice(1).filter(([, n]) => n >= Math.max(3, total * 0.002)).sort((a, b) => far(b[0]) - far(a[0]))[0];
    return { bg, fg: strong && far(strong[0]) > 24 ? rgb(strong[0]) : null };
  });
};

const samplePng = async (tools, file, regions) => {
  await tools.page.evaluate(sampleInPage);
  return tools.page.evaluate(async ({ url, regions: list }) => {
    const bmp = await createImageBitmap(await (await fetch(url)).blob());
    const c = document.createElement('canvas');
    c.width = bmp.width; c.height = bmp.height;
    const ctx = c.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(bmp, 0, 0);
    return window.__sample(ctx, list, 1);
  }, { url: tools.share(file), regions });
};

const mergeLines = (items) => {
  const lines = [];
  items.filter((i) => i.text.trim()).sort((a, b) => a.baseline - b.baseline || a.x - b.x).forEach((it) => {
    const line = lines.find((l) => Math.abs(l.baseline - it.baseline) < it.size * 0.2 && it.x - (l.x + l.w) < Math.max(l.size, it.size) * 0.9 && it.x >= l.x + l.w - it.size * 0.5);
    if (!line) { lines.push({ ...it, parts: [it] }); return; }
    const gap = it.x - (line.x + line.w);
    line.text += (gap > it.size * 0.12 && !/\s$/.test(line.text) && !/^\s/.test(it.text) ? ' ' : '') + it.text;
    line.w = Math.max(line.w, it.x + it.w - line.x);
    line.parts.push(it);
  });
  return lines.map((l) => { const main = [...l.parts].sort((a, b) => b.text.length - a.text.length)[0]; return { ...l, size: main.size, font: main.font, ascent: main.ascent, descent: main.descent }; });
};

const loadPdf = async (tools, { file, page: number = 1, width, outFile }) => {
  if (!fs.existsSync(file)) throw new DesignError(`PDF not found: ${file}`);
  await tools.page.evaluate(sampleInPage);
  const raw = await tools.page.evaluate(async ({ url, number: n, width: target, origin }) => {
    const pdfjs = await import(`${origin}/legacy/build/pdf.mjs`);
    pdfjs.GlobalWorkerOptions.workerSrc = `${origin}/legacy/build/pdf.worker.mjs`;
    let doc;
    try { doc = await pdfjs.getDocument({ url, cMapUrl: `${origin}/cmaps/`, cMapPacked: true, standardFontDataUrl: `${origin}/standard_fonts/`, wasmUrl: `${origin}/wasm/`, isEvalSupported: false }).promise; } catch (e) { return { error: e.message }; }
    if (n > doc.numPages) return { error: `the PDF has ${doc.numPages} page(s), page ${n} was asked for` };
    const page = await doc.getPage(n);
    const natural = page.getViewport({ scale: 1 });
    const scale = target ? target / natural.width : 1;
    const vp = page.getViewport({ scale });
    const up = Math.min(3, 16000 / Math.max(vp.width, vp.height));
    const big = page.getViewport({ scale: scale * up });
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(big.width); canvas.height = Math.round(big.height);
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    await page.render({ canvasContext: ctx, canvas, viewport: big }).promise;
    const content = await page.getTextContent({ disableNormalization: false });
    const items = content.items.filter((i) => i.str !== undefined && i.str.trim()).map((i) => {
      const t = pdfjs.Util.transform(vp.transform, i.transform);
      const st = content.styles[i.fontName] || {};
      let font = '';
      try { font = page.commonObjs.get(i.fontName).name; } catch { font = ''; }
      return { text: i.str, x: t[4], baseline: t[5], w: i.width * scale, size: Math.hypot(t[2], t[3]), rotated: Math.abs(t[1]) > 0.01, font, ascent: st.ascent || 0.9, descent: st.descent || -0.2 };
    }).filter((i) => !i.rotated);
    window.__pdf = { ctx, up };
    const small = document.createElement('canvas');
    small.width = Math.round(vp.width); small.height = Math.round(vp.height);
    small.getContext('2d').drawImage(canvas, 0, 0, small.width, small.height);
    const corner = ctx.getImageData(2, canvas.height - 3, 1, 1).data;
    return { width: vp.width, height: vp.height, natural: natural.width, items, png: small.toDataURL('image/png').split(',')[1], corner: [corner[0], corner[1], corner[2]] };
  }, { url: tools.share(file), number, width, origin: ORIGIN });
  if (raw.error) throw new DesignError(`Could not read ${path.basename(file)}: ${raw.error}`);
  fs.writeFileSync(outFile, Buffer.from(raw.png, 'base64'));
  const lines = mergeLines(raw.items);
  const regions = lines.map((l) => ({ x: l.x, y: l.baseline - l.size * 0.8, w: l.w, h: l.size }));
  const colors = await tools.page.evaluate((list) => window.__sample(window.__pdf.ctx, list, window.__pdf.up), regions);
  const { rgbToHex } = require('./util');
  const hex = (c) => (c ? rgbToHex(c) : null);
  const texts = lines.map((l, i) => {
    const cy = l.baseline - ((l.ascent + l.descent) / 2) * l.size;
    const f = fontInfo(l.font);
    return { id: `line-${i + 1}`, text: l.text, x: l.x, y: l.baseline - l.size, w: l.w, h: l.size * 1.2, align: 'LEFT', size: l.size, weight: f.weight, family: f.family, lineHeight: null, letterSpacing: null, color: colors[i] && hex(colors[i].fg), bg: colors[i] && hex(colors[i].bg), lines: 1, firstCy: cy, lastCy: cy, baseline: l.baseline };
  });
  return { source: 'pdf', width: raw.width, height: raw.height, scaled: Math.abs(raw.natural - raw.width) > 0.5 ? raw.width / raw.natural : 1, background: hex(raw.corner), texts, images: [], image: outFile };
};

module.exports = { openTools, loadPdf, samplePng, fontInfo, mergeLines };
