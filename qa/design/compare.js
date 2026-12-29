const { colorDiff, blend, parseCssColor, normalize, similarity } = require('./util');

const DEFAULT_TOLERANCE = { layout: 5, fontSize: 0.6, lineHeight: 1, letterSpacing: 0.5, radius: 1, border: 0.5, color: 8, colorMeasured: 24 };

const round = (n) => Math.round(n * 10) / 10;
const short = (s) => { const t = String(s).replace(/\s+/g, ' ').trim(); return t.length > 50 ? `${t.slice(0, 47)}...` : t; };
const famKey = (f) => String(f || '').toLowerCase().replace(/[^a-z0-9]/g, '').replace(/(variable|vf|mt|ps)+$/, '');
const firstFamily = (stack) => String(stack).split(',')[0].replace(/["']/g, '').trim();
const caseOf = (text, transform) => (transform === 'uppercase' ? text.toUpperCase() : transform === 'lowercase' ? text.toLowerCase() : transform === 'capitalize' ? text.replace(/(^|\s)\S/g, (c) => c.toUpperCase()) : text);

const splitParagraphs = (t) => {
  const parts = t.text.split(/[\n\u2029]+/).filter((p) => p.trim());
  if (parts.length < 2) return null;
  return parts.map((text, i) => ({ ...t, ...(t.paras && t.paras.length === parts.length ? { color: t.paras[i].color, weight: t.paras[i].weight || t.weight } : {}), id: `${t.id}#${i + 1}`, text, lines: null, firstCy: i === 0 ? t.firstCy : null, lastCy: i === parts.length - 1 ? t.lastCy : null }));
};

const matchTexts = (design, blocks, overrides) => {
  const norm = blocks.map((b) => normalize(b.text));
  const used = blocks.map(() => []);
  const free = (b, s, e) => used[b].every(([us, ue]) => e <= us || s >= ue);
  const pairs = [];
  const missing = [];
  let prev = null;
  let drift = 0;
  const find = (t) => {
    const dn = normalize(t.text).text;
    if (!dn) return null;
    const target = (t.firstCy === null ? t.y : t.firstCy) + drift;
    const loose = dn.length >= 12 || dn.split(' ').length >= 3;
    let best = null;
    norm.forEach((n, b) => {
      for (let s = n.text.indexOf(dn); s >= 0; s = n.text.indexOf(dn, s + 1)) {
        const e = s + dn.length;
        const edge = !/[\p{L}\p{N}]/u.test(n.text[s - 1] || '') && !/[\p{L}\p{N}]/u.test(n.text[e] || '');
        const exact = dn.length === n.text.length;
        // The next line of a text already matched. In columns the lines of a PDF alternate, so an earlier line counts when it starts at the same x.
        const follows = (prev && prev.block === b && s >= prev.end && s - prev.end <= 2) || pairs.some((p) => p.block === b && s >= p.e && s - p.e <= 2 && Math.abs(p.design.x - t.x) <= 2);
        if (!edge || !free(b, s, e) || (!exact && !loose && !follows)) continue;
        const y = blocks[b].y + (blocks[b].h * s) / Math.max(1, n.text.length);
        const cost = Math.abs(y - target) + Math.abs(blocks[b].x - t.x) * 0.5 - (exact ? 10000 : 0) - (follows ? 20000 : 0);
        if (!best || cost < best.cost) best = { block: b, s, e, cost };
      }
    });
    return best && { ...best, start: norm[best.block].map[best.s], stop: norm[best.block].map[best.e - 1] + 1, kind: 'same' };
  };
  const take = (t, m) => {
    used[m.block].push([m.s, m.e]);
    pairs.push({ design: t, block: m.block, start: m.start, end: m.stop, s: m.s, e: m.e, kind: m.kind });
    prev = { block: m.block, end: m.e };
    if (t.firstCy !== null) drift = blocks[m.block].y + (blocks[m.block].h * m.s) / Math.max(1, norm[m.block].text.length) - t.y;
  };
  const whole = (b, kind) => ({ block: b, s: 0, e: norm[b].text.length, start: 0, stop: blocks[b].text.length, kind });
  const rest = [];
  design.forEach((t) => {
    if (overrides.has(t.id)) { const b = overrides.get(t.id); if (b >= 0) { take(t, whole(b, 'mapped')); return; } missing.push({ design: t, reason: 'the mapped selector has no visible text on the page' }); return; }
    const m = find(t);
    if (m) { take(t, m); return; }
    const parts = splitParagraphs(t);
    const found = parts ? parts.map((p) => { const pm = find(p); if (pm) take(p, pm); return pm; }) : [];
    if (!found.some(Boolean)) { rest.push(t); return; }
    found.forEach((pm, i) => { if (!pm) rest.push(parts[i]); });
  });
  rest.forEach((t) => {
    const dn = normalize(t.text).text;
    let best = null;
    norm.forEach((n, b) => { if (used[b].length) return; const score = similarity(dn, n.text); if (score >= 0.75 && (!best || score > best.score)) best = { b, score }; });
    if (best) take(t, whole(best.b, 'similar')); else missing.push({ design: t, reason: 'not found on the page' });
  });
  const extra = blocks.filter((b, i) => !used[i].length);
  return { pairs, missing, extra };
};

const isSolid = (fill) => !!fill && fill.type === 'SOLID' && fill.alpha > 0.99 && !fill.image;

const designBoxes = (boxes, background, tol) => {
  let under = background;
  return [...boxes].reverse().filter((b) => {
    const same = !b.stroke && isSolid(b.fill) && under && colorDiff(b.fill.hex, under) <= tol;
    if (b.fill) under = isSolid(b.fill) ? b.fill.hex : null;
    return !same;
  }).reverse();
};

const flat = (css, under) => { const c = parseCssColor(css); if (!c || c.alpha < 0.01) return null; return c.alpha > 0.99 ? c : under ? { hex: blend(c.hex, c.alpha, under), alpha: 1 } : c; };

const pageBoxes = (boxes, background, tol) => {
  let under = background;
  const kept = [];
  [...boxes].reverse().forEach((b) => {
    const color = flat(b.bg, under);
    const line = b.borderColor && flat(b.borderColor, color && color.alpha > 0.99 ? color.hex : under);
    const same = !b.borderWidth && !b.bgImage && (!color || (color.alpha > 0.99 && under && colorDiff(color.hex, under) <= tol));
    if (b.bgImage || (color && color.alpha <= 0.99)) under = null; else if (color) under = color.hex;
    if (same) return;
    const box = { ...b, color, line };
    const last = kept[kept.length - 1];
    if (last && !last.borderWidth && ['x', 'y', 'w', 'h'].every((k) => Math.abs(last[k] - b[k]) <= 2)) kept[kept.length - 1] = { ...box, bgImage: b.bgImage || (last.bgImage && !(color && color.alpha > 0.99)), color: color || last.color };
    else kept.push(box);
  });
  return { boxes: kept.reverse(), under };
};

const above = (pairs) => (p, sameColumn = true) => {
  const t = p.design;
  if (t.firstCy === null) return null;
  const c = pairs.filter((q) => q !== p && q.page && q.design.lastCy !== null && q.design.lastCy < t.firstCy - Math.min(t.size, q.design.size) * 0.6 && (!sameColumn || Math.min(t.x + t.w, q.design.x + q.design.w) - Math.max(t.x, q.design.x) > 1));
  return c.sort((a, b) => b.design.lastCy - a.design.lastCy)[0] || null;
};

const compareFrame = ({ design, pairs, missing, extra, info, tolerance }) => {
  const tol = { ...DEFAULT_TOLERANCE, ...tolerance };
  const rows = [];
  const add = (status, area, item, detail, at) => rows.push({ status, area, item, detail, at });
  const measured = design.source === 'pdf';
  const colorTol = measured ? tol.colorMeasured : tol.color;
  const note = measured ? ' (measured from the PDF)' : '';
  const pageBg = (parseCssColor(info.background) || { hex: '#FFFFFF' }).hex;
  const live = pairs.filter((p) => p.page);
  const prevOf = above(live);
  const seenBox = new Set();
  const fonts = new Set(info.fonts.map(famKey));
  const unloaded = new Set();
  const wrongFonts = new Map();
  const unknown = { weight: 0, color: 0, family: 0 };

  live.forEach((p) => {
    const t = p.design;
    const g = p.page;
    const label = `"${short(t.text)}"`;
    const at = { design: t, page: { x: g.left, y: g.top, w: g.right - g.left, h: g.bottom - g.top } };
    const check = (ok, area, detail) => add(ok ? 'PASS' : 'FAIL', area, label, detail, at);
    const vs = (name, want, got, unit = 'px') => `${name}: design ${want}${unit}, page ${got}${unit}`;

    if (p.kind === 'similar') check(false, 'text', `Different text on the page: "${short(p.pageText)}"`);
    else if (p.kind === 'mapped') add('INFO', 'text', label, `Compared with "${short(p.pageText)}" (set in "map")`, at);
    else {
      const shown = caseOf(p.pageText, g.transform).replace(/\s+/g, ' ').trim();
      const want = t.text.replace(/\s+/g, ' ').trim();
      const same = shown === want || normalize(shown).text !== normalize(want).text || shown.toLowerCase() !== want.toLowerCase();
      check(same, 'text', same ? 'Text matches' : `Letter case differs: page shows "${short(shown)}"`);
    }

    check(Math.abs(g.size - t.size) <= tol.fontSize, 'font size', vs('Font size', round(t.size), round(g.size)));
    if (t.weight) check(g.weight === t.weight, 'font weight', vs('Font weight', t.weight, g.weight, '')); else unknown.weight++;
    if (t.family) {
      const a = famKey(t.family);
      const b = famKey(firstFamily(g.family));
      const ok = a === b || (measured && a.length > 3 && b.length > 3 && (a.startsWith(b) || b.startsWith(a)));
      if (ok) check(true, 'font family', vs('Font', t.family, firstFamily(g.family), ''));
      else { const k = `Font: design ${t.family}, page ${firstFamily(g.family)}`; wrongFonts.set(k, [...(wrongFonts.get(k) || []), label]); }
    } else unknown.family++;
    if (!fonts.has(famKey(firstFamily(g.family)))) unloaded.add(firstFamily(g.family));
    if (t.lineHeight && g.lineHeight && !(t.autoLineHeight && g.lines === 1 && (t.lines || 1) === 1) && (g.lines > 1 || (t.lines || 1) > 1 || !measured)) check(Math.abs(g.lineHeight - t.lineHeight) <= tol.lineHeight, 'line height', vs('Line height', round(t.lineHeight), round(g.lineHeight)));
    if (t.letterSpacing !== null) check(Math.abs(g.letterSpacing - t.letterSpacing) <= tol.letterSpacing, 'letter spacing', vs('Letter spacing', round(t.letterSpacing), round(g.letterSpacing)));
    const behind = pageBoxes(g.boxes, pageBg, tol.color);
    const raw = parseCssColor(g.color);
    const color = raw && (raw.alpha * g.alpha > 0.99 ? raw : behind.under ? { hex: blend(raw.hex, raw.alpha * g.alpha, behind.under), alpha: 1 } : null);
    if (t.color && color) check(colorDiff(t.color, color.hex) <= colorTol, 'text color', `Text color: design ${t.color}, page ${color.hex}${note}`); else unknown.color++;
    if (t.bg && p.pageBg) check(colorDiff(t.bg, p.pageBg) <= tol.color, 'background', `Background behind the text: design ${t.bg}, page ${p.pageBg}${note}`);

    if (t.lines && p.kind === 'same') check(g.lines === t.lines, 'wrapping', measured ? (g.lines === 1 ? 'Line breaks match' : 'This line of the design is split over two lines on the page') : `Lines: design ${t.lines}, page ${g.lines}`);

    const dx = { LEFT: g.left - t.x, RIGHT: g.right - (t.x + t.w), CENTER: g.center - (t.x + t.w / 2) };
    const own = dx[t.align] === undefined ? dx.LEFT : dx[t.align];
    const xOff = t.align === 'LEFT' && Math.abs(dx.CENTER) < Math.abs(own) ? dx.CENTER : own;
    const follows = measured && live.some((q) => q !== p && q.block === p.block && q.e <= p.s && p.s - q.e <= 2);
    if (!follows || g.lines === 1) check(Math.abs(xOff) <= tol.layout, 'horizontal position', `Horizontal position: page is ${round(Math.abs(xOff))}px ${xOff < 0 ? 'left' : 'right'} of the design`);

    const gapOf = (r) => ({ want: t.firstCy - r.design.lastCy, got: g.firstCy - r.page.lastCy });
    const q = prevOf(p);
    const near = prevOf(p, false);
    if (q) {
      const { want, got } = gapOf(q);
      const other = gapOf(near);
      if (measured && q.block === p.block && p.s - q.e >= 0 && p.s - q.e <= 2) {
        if (g.lineHeight && g.lines === 1) check(Math.abs(g.lineHeight - (t.baseline - q.design.baseline)) <= tol.lineHeight, 'line height', vs('Line height', round(t.baseline - q.design.baseline), round(g.lineHeight)));
      } else check(Math.min(Math.abs(got - want), Math.abs(other.got - other.want)) <= tol.layout, 'vertical spacing', `Distance from "${short(q.design.text)}" above: design ${round(want)}px, page ${round(got)}px (${got > want ? '+' : ''}${round(got - want)})`);
    } else if (t.firstCy !== null) check(Math.abs(g.firstCy - t.firstCy) <= tol.layout, 'vertical spacing', `Distance from the top of the page: design ${round(t.firstCy)}px, page ${round(g.firstCy)}px`);

    if (design.source !== 'figma') return;
    const wanted = designBoxes(t.boxes, design.background, tol.color);
    const found = behind.boxes;
    const free = new Set(found);
    wanted.forEach((b) => {
      const h = [...free].map((c) => ({ c, cost: Math.abs(c.w - b.w) + Math.abs(c.h - b.h) })).filter((o) => o.cost <= Math.max(60, (b.w + b.h) * 0.5)).sort((x, y) => x.cost - y.cost).map((o) => o.c)[0];
      if (h) free.delete(h);
      if (seenBox.has(b.id)) return;
      seenBox.add(b.id);
      compareBox(b, h);
    });
    const inner = found[0];
    const key = inner && `${inner.name}:${round(inner.x)}:${round(inner.y)}`;
    if (!inner || !free.has(inner) || seenBox.has(key)) return;
    seenBox.add(key);
    add('FAIL', 'background', `Box ${inner.name} around ${label}`, `The page has a background or border here (${inner.bgImage ? 'image or gradient' : inner.color ? inner.color.hex : 'border'}), the design has none`, { design: t, page: inner });

    function compareBox(b, h) {
      const item = `Box "${short(b.name)}" around ${label}`;
      const boxAt = { design: b, page: h || null };
      const boxCheck = (ok, area, detail) => add(ok ? 'PASS' : 'FAIL', area, item, detail, boxAt);
      if (!h && b.fill && !isSolid(b.fill)) { add('MANUAL', 'background', item, 'Image, gradient or see-through background: compare by eye', boxAt); return; }
      if (!h) { boxCheck(false, 'background', `The design has a background or border here (${b.fill && b.fill.hex ? b.fill.hex : b.fill ? 'image or gradient' : 'border'}), the page has none of that size`); return; }
      boxCheck(Math.abs(h.w - b.w) <= tol.layout, 'box size', vs('Width', round(b.w), round(h.w)));
      boxCheck(Math.abs(h.h - b.h) <= tol.layout, 'box size', vs('Height', round(b.h), round(h.h)));
      if (b.radius !== null) { const want = Math.min(b.radius, Math.min(b.w, b.h) / 2); boxCheck(Math.abs(h.radius - want) <= tol.radius, 'corner radius', vs('Corner radius', round(want), round(h.radius))); }
      if (isSolid(b.fill) && !h.bgImage) boxCheck(!!h.color && h.color.alpha > 0.99 && colorDiff(h.color.hex, b.fill.hex) <= tol.color, 'background', `Background: design ${b.fill.hex}, page ${h.color ? h.color.hex : 'none'}`);
      else if (!b.fill) boxCheck(!h.color && !h.bgImage, 'background', `Background: design none, page ${h.bgImage ? 'image or gradient' : h.color ? h.color.hex : 'none'}`);
      else add('MANUAL', 'background', item, 'Image, gradient or see-through background: compare by eye', boxAt);
      if (b.strokeWidth !== null) boxCheck(Math.abs(h.borderWidth - b.strokeWidth) <= tol.border, 'border', vs('Border', b.strokeWidth, h.borderWidth));
      if (b.stroke && b.stroke.hex && h.line) boxCheck(colorDiff(h.line.hex, b.stroke.hex) <= tol.color, 'border', `Border color: design ${b.stroke.hex}, page ${h.line.hex}`);
    }
  });

  missing.forEach((m) => add('FAIL', 'text', `"${short(m.design.text)}"`, `Design text ${m.reason}`, { design: m.design, page: null }));

  const usedImages = new Set();
  design.images.forEach((d) => {
    const ref = live.filter((p) => p.design.firstCy !== null && p.design.firstCy <= d.y + d.h).pop();
    const drift = ref ? ref.page.firstCy - ref.design.firstCy : 0;
    const c = info.images.map((i, n) => ({ i, n, cost: Math.abs(i.x - d.x) + Math.abs(i.y - d.y - drift) + Math.abs(i.w - d.w) + Math.abs(i.h - d.h) })).filter((o) => !usedImages.has(o.n)).sort((a, b) => a.cost - b.cost)[0];
    const label = `Image "${short(d.name)}"`;
    if (!c || c.cost > (d.w + d.h) * 0.8 + 40) { add('FAIL', 'image', label, 'No image near this place on the page', { design: d, page: null }); return; }
    usedImages.add(c.n);
    const at = { design: d, page: c.i };
    [['Width', d.w, c.i.w], ['Height', d.h, c.i.h], ['Left edge', d.x, c.i.x]].forEach(([n, want, got]) => add(Math.abs(got - want) <= tol.layout ? 'PASS' : 'FAIL', 'image', label, `${n}: design ${round(want)}px, page ${round(got)}px`, at));
    if (d.radius !== null) add(Math.abs(Math.min(c.i.radius, Math.min(c.i.w, c.i.h) / 2) - Math.min(d.radius, Math.min(d.w, d.h) / 2)) <= tol.radius ? 'PASS' : 'FAIL', 'image', label, `Corner radius: design ${round(d.radius)}px, page ${round(c.i.radius)}px`, at);
  });

  if (design.repeated) add('INFO', 'text', 'Repeated layers', `${design.repeated} text(s) lie exactly on top of an identical text in the design and were counted once`);
  if (measured && design.texts.length) add('MANUAL', 'image', 'Images, cards and buttons', 'A PDF does not give their exact size: compare them by eye in the side-by-side pictures');
  wrongFonts.forEach((list, k) => add('FAIL', 'font family', `${list.length} text(s)`, `${k}. Texts: ${list.slice(0, 6).join(', ')}${list.length > 6 ? ', ...' : ''}`));
  if (unloaded.size) add('INFO', 'font family', 'Fonts', `Not loaded as a web font on the page: ${[...unloaded].join(', ')}. Check that visitors see the right font.`);
  if (unknown.weight) add('BLOCKED', 'font weight', 'Font weight', `UNSURE for ${unknown.weight} text(s): the design file does not name the weight`);
  if (unknown.color) add('BLOCKED', 'text color', 'Text color', `UNSURE for ${unknown.color} text(s): gradient, see-through or unreadable color`);
  if (unknown.family) add('BLOCKED', 'font family', 'Font family', `UNSURE for ${unknown.family} text(s): the design file does not name the font`);
  if (extra.length) add('INFO', 'text', 'Text only on the page', `${extra.length}: ${extra.slice(0, 12).map((b) => `"${short(b.text)}"`).join(', ')}${extra.length > 12 ? ', ...' : ''}`);
  add('INFO', 'layout', 'Page height', `Design ${round(design.height)}px, page ${info.height}px`);
  return rows;
};

const behaviorChecks = ({ design, info }) => {
  const h = design.hints;
  const b = info.behavior;
  if (!h || !b) return [];
  const rows = [];
  const add = (ok, item, good, bad) => rows.push({ status: ok ? 'PASS' : 'FAIL', area: 'behavior', item, detail: ok ? good : bad });
  if (h.slider) add(b.sliders > 0, 'Slider', 'The design has a slider and so has the page', 'The design has a slider (arrows or dots), the page has none');
  if (h.play) add(b.play > 0, 'Video', 'The design has a video with a play button and so has the page', 'The design has a video with a play button, the page has no video or play button');
  if (h.chevrons && b.arrows.length) add(b.arrows.every((r) => r < 0.9), 'Arrow shape', 'The arrows are chevrons as in the design', 'The design uses a chevron (narrow, no shaft), the page shows a square arrow');
  return rows;
};

const generalChecks = ({ info, errors, first }) => {
  const rows = [];
  const add = (ok, item, good, bad) => rows.push({ status: ok ? 'PASS' : 'FAIL', area: 'page', item, detail: ok ? good : bad });
  add(!info.wide.length && info.pageWidth <= info.viewport + 1, 'Horizontal scroll', 'None', `The page is ${info.pageWidth}px wide in a ${info.viewport}px window (${info.wide.join(', ')})`);
  add(!info.cut.length, 'Cut off at the edge', 'No text or field is cut off', `Runs past the edge of the window and is cut off: ${info.cut.slice(0, 8).map((t) => `"${short(t)}"`).join(', ')}`);
  add(!info.overlap.length, 'Overlapping text', 'No texts overlap', `Texts on top of each other: ${info.overlap.slice(0, 5).map(([a, b]) => `"${short(a)}" and "${short(b)}"`).join(', ')}`);
  add(!info.broken.length, 'Broken words', 'No word is split over two lines', `Split over two lines: ${info.broken.slice(0, 8).join(', ')}`);
  const bad = info.images.filter((i) => i.broken);
  add(!bad.length, 'Images load', 'All images load', `Not loading: ${bad.map((i) => i.src).join(', ')}`);
  if (!first) return rows;
  add(!info.weights.length, 'Font weights', 'Every weight in use is loaded', `Not loaded, so the browser shows another weight: ${info.weights.slice(0, 6).join(', ')}`);
  const h1 = info.headings.filter((h) => h.level === 1).length;
  add(h1 === 1, 'One H1', 'One H1', `${h1} H1 headings`);
  const skips = info.headings.filter((h, i) => i > 0 && h.level > info.headings[i - 1].level + 1);
  add(!skips.length, 'Heading order', 'No skipped level', `Skipped level before: ${skips.map((h) => `H${h.level} "${short(h.text)}"`).join(', ')}`);
  add(!errors.length, 'Console errors', 'None', [...new Set(errors)].slice(0, 5).join(' / '));
  return rows;
};

module.exports = { behaviorChecks, DEFAULT_TOLERANCE, matchTexts, compareFrame, generalChecks };
