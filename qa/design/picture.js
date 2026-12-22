const compareInPage = async ({ design, page, regions, masks, scale, shift }) => {
  const load = async (url, width) => {
    const bmp = await createImageBitmap(await (await fetch(url)).blob());
    const c = document.createElement('canvas');
    c.width = width || bmp.width;
    c.height = Math.round((bmp.height * c.width) / bmp.width);
    const ctx = c.getContext('2d', { willReadFrequently: true });
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(bmp, 0, 0, c.width, c.height);
    return { w: c.width, h: c.height, d: ctx.getImageData(0, 0, c.width, c.height).data };
  };
  const first = await createImageBitmap(await (await fetch(design)).blob());
  const a = await load(design, Math.min(first.width, scale.page));
  const b = await load(page, a.w);
  const k = a.w / scale.page;
  const gray = (p, x, y) => { const i = (y * p.w + x) * 4; return p.d[i] * 0.299 + p.d[i + 1] * 0.587 + p.d[i + 2] * 0.114; };
  const hidden = (x, y) => masks.some((m) => x / k >= m.x - 3 && x / k <= m.x + m.w + 3 && y / k >= m.y - 3 && y / k <= m.y + m.h + 3);
  return regions.map((r) => {
    const x0 = Math.max(0, Math.floor(r.x * k));
    const y0 = Math.max(0, Math.floor(r.y * k));
    const x1 = Math.min(a.w, Math.ceil((r.x + r.w) * k));
    const y1 = Math.min(a.h, Math.ceil((r.y + r.h) * k));
    const step = Math.max(1, Math.floor(Math.sqrt(((x1 - x0) * (y1 - y0)) / 40000)));
    const points = [];
    for (let y = y0; y < y1; y += step) for (let x = x0; x < x1; x += step) if (!r.masked || !hidden(x, y)) points.push([x, y, gray(a, x, y)]);
    if (points.length < 30) return null;
    const mean = points.reduce((s, p) => s + p[2], 0) / points.length;
    const spread = Math.sqrt(points.reduce((s, p) => s + (p[2] - mean) ** 2, 0) / points.length);
    const reach = Math.ceil(shift * k);
    let best = null;
    for (let dy = -reach; dy <= reach; dy++) for (let dx = -reach; dx <= reach; dx++) {
      const ox = Math.round((r.dx || 0) * k) + dx;
      const oy = Math.round((r.dy || 0) * k) + dy;
      let n = 0; let sa = 0; let sb = 0; let saa = 0; let sbb = 0; let sab = 0;
      for (const [x, y, v] of points) {
        const px = x + ox; const py = y + oy;
        if (px < 0 || py < 0 || px >= b.w || py >= b.h) continue;
        const u = gray(b, px, py);
        n++; sa += v; sb += u; saa += v * v; sbb += u * u; sab += v * u;
      }
      if (n < points.length * 0.8) continue;
      const va = saa / n - (sa / n) ** 2;
      const vb = sbb / n - (sb / n) ** 2;
      const same = va < 1 && vb < 1 ? 1 : va < 1 || vb < 1 ? 0 : (sab / n - (sa / n) * (sb / n)) / Math.sqrt(va * vb);
      if (!best || same > best.same) best = { same, light: sb / n - sa / n };
    }
    return best && { ...best, spread };
  });
};

const PHOTO = { same: 0.9, light: 8 };
const ICON = { good: 0.8, bad: 0.4 };

const pictureChecks = async ({ tools, design, designFile, pageFile, pairs, rows }) => {
  const missing = new Set(rows.filter((r) => r.status === 'FAIL' && r.area === 'image' && r.at && !r.at.page).map((r) => r.at.design.id));
  const live = pairs.filter((p) => p.page && p.design.firstCy !== null);
  const near = (d) => live.map((p) => ({ p, far: Math.hypot(Math.max(p.design.x - d.x - d.w, d.x - p.design.x - p.design.w, 0), Math.max(p.design.y - d.y - d.h, d.y - p.design.y - p.design.h, 0)) })).sort((a, b) => a.far - b.far)[0];
  const move = (d) => { const n = near(d); return n ? Math.round(n.p.page.firstCy - n.p.design.firstCy) : 0; };
  const icons = design.icons || [];
  const list = [
    ...design.images.filter((d) => !missing.has(d.id)).map((d) => ({ d, region: { ...d, masked: true, dy: move(d) } })),
    ...icons.map((d) => ({ d, icon: true, region: { x: d.x - 3, y: d.y - 3, w: d.w + 6, h: d.h + 6, dy: move(d) } })),
  ];
  if (!list.length) return [];
  const masks = [...design.texts, ...icons].map(({ x, y, w, h }) => ({ x, y, w, h }));
  const regions = list.map(({ region: { x, y, w, h, dy, masked } }) => ({ x, y, w, h, dy, masked }));
  const got = await tools.page.evaluate(compareInPage, { design: tools.share(designFile), page: tools.share(pageFile), regions, masks, scale: { page: design.width }, shift: 6 });
  return list.map(({ d, icon }, i) => {
    const g = got[i];
    const n = near(d);
    const item = icon ? `Icon${n ? ` near "${n.p.design.text.replace(/\s+/g, ' ').trim().slice(0, 40)}"` : ` "${d.name}"`}` : `Image "${d.name}"`;
    const row = (status, detail) => ({ status, area: 'picture', item, detail, at: { design: d, page: null } });
    if (!g) return row('MANUAL', 'Too small or covered to compare: look at it in the side-by-side picture');
    const percent = `${Math.max(0, Math.round(g.same * 100))}% alike`;
    if (icon) return g.same >= ICON.good ? row('PASS', percent) : row(g.same < ICON.bad ? 'FAIL' : 'MANUAL', `The icon looks different (${percent}): compare shape, size, color and place`);
    if (g.same < PHOTO.same) return row('FAIL', `The picture looks different (${percent}): check crop, size, position and overlay`);
    if (Math.abs(g.light) > PHOTO.light) return row('FAIL', `The picture is ${g.light > 0 ? 'lighter' : 'darker'} than the design: check overlay and opacity`);
    return row('PASS', percent);
  });
};

module.exports = { pictureChecks };
