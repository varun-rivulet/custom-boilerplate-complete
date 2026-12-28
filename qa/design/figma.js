const fs = require('fs');
const path = require('path');
const { REPO_ROOT, CACHE_DIR } = require('../config');
const { DesignError, rgbToHex, blend } = require('./util');

const API = 'https://api.figma.com';

const parseFigmaUrl = (url) => {
  const m = String(url).match(/figma\.com\/(?:design|file|proto)\/([A-Za-z0-9]+)(?:\/branch\/([A-Za-z0-9]+))?/);
  const node = String(url).match(/[?&]node-id=([^&#]+)/);
  if (!m) throw new DesignError('This is not a Figma design link (expected figma.com/design/<file>/...).');
  if (!node) throw new DesignError('The Figma link has no node-id. In Figma, right-click the page frame > Copy link to selection.');
  return { fileKey: m[2] || m[1], nodeId: decodeURIComponent(node[1]).replace(/-/g, ':') };
};

const loadFigmaToken = () => {
  if (process.env.FIGMA_TOKEN) return process.env.FIGMA_TOKEN;
  const file = path.join(REPO_ROOT, '.env');
  const line = fs.existsSync(file) && fs.readFileSync(file, 'utf8').split(/\r?\n/).find((l) => /^\s*FIGMA_TOKEN\s*=/.test(l));
  const token = line ? line.split('=').slice(1).join('=').trim().replace(/^["']|["']$/g, '') : '';
  if (!token) throw new DesignError('Missing FIGMA_TOKEN in .env. Create a personal access token in Figma (scope: file content, read only), or export the frame as JSON and use "figmaJson" (see qa/README.md).');
  return token;
};

const request = async (url, token) => {
  const res = await fetch(API + url, { headers: { 'X-Figma-Token': token } });
  if (res.ok) return res.json();
  if (res.status === 429) throw new DesignError(`Figma rate limit reached; try again in ${res.headers.get('retry-after') || '?'} seconds. View and Collab seats get very few requests a month.`);
  if (res.status === 403) throw new DesignError('Figma refused the token (403): check that it is valid, has the "file content" read scope and that its owner can open the file.');
  if (res.status === 404) throw new DesignError('Figma file not found (404): check the link and that the token owner can open the file.');
  throw new DesignError(`Figma API answered ${res.status}.`);
};

const fetchFigma = async ({ url, refresh }) => {
  const { fileKey, nodeId } = parseFigmaUrl(url);
  const dir = path.join(CACHE_DIR, 'figma');
  const base = path.join(dir, `${fileKey}-${nodeId.replace(/[^A-Za-z0-9]/g, '_')}`);
  const jsonFile = `${base}.json`;
  const imageFile = `${base}.png`;
  if (!refresh && fs.existsSync(jsonFile) && fs.existsSync(imageFile)) return { json: JSON.parse(fs.readFileSync(jsonFile, 'utf8')), image: imageFile, cached: fs.statSync(jsonFile).mtime };
  const token = loadFigmaToken();
  const id = encodeURIComponent(nodeId);
  const json = await request(`/v1/files/${fileKey}/nodes?ids=${id}`, token);
  if (!json.nodes || !json.nodes[nodeId]) throw new DesignError(`Figma has no node ${nodeId} in this file.`);
  const images = await request(`/v1/images/${fileKey}?ids=${id}&format=png&scale=1`, token);
  const src = images.images && images.images[nodeId];
  if (!src) throw new DesignError('Figma could not render the frame as an image.');
  const png = await fetch(src);
  if (!png.ok) throw new DesignError(`Could not download the Figma frame image (${png.status}).`);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(jsonFile, JSON.stringify(json));
  fs.writeFileSync(imageFile, Buffer.from(await png.arrayBuffer()));
  return { json, image: imageFile, cached: null };
};

const rootOf = (json) => {
  if (json.nodes) { const first = Object.values(json.nodes).find(Boolean); return first && first.document; }
  return json.document || json;
};

const paintOf = (paints, opacity) => {
  const visible = (paints || []).filter((p) => p.visible !== false && (p.opacity === undefined || p.opacity > 0));
  const top = visible[visible.length - 1];
  if (!top) return null;
  if (top.type !== 'SOLID') return { type: top.type, image: visible.some((p) => p.type === 'IMAGE') };
  const alpha = (top.opacity === undefined ? 1 : top.opacity) * (top.color.a === undefined ? 1 : top.color.a) * opacity;
  return { type: 'SOLID', hex: rgbToHex([top.color.r, top.color.g, top.color.b].map((v) => Math.round(v * 255))), alpha, image: visible.some((p) => p.type === 'IMAGE') };
};

const mainStyle = (node) => {
  const counts = {};
  const overrides = node.characterStyleOverrides || [];
  for (let i = 0; i < node.characters.length; i++) { const k = overrides[i] || 0; counts[k] = (counts[k] || 0) + 1; }
  const key = Object.keys(counts).sort((a, b) => counts[b] - counts[a])[0];
  const over = key && key !== '0' ? (node.styleOverrideTable || {})[key] || {} : {};
  return { style: { ...node.style, ...over }, fills: over.fills || node.fills };
};

const applyCase = (text, textCase) => {
  if (textCase === 'UPPER') return text.toUpperCase();
  if (textCase === 'LOWER') return text.toLowerCase();
  if (textCase === 'TITLE') return text.replace(/(^|\s)\S/g, (c) => c.toUpperCase());
  return text;
};

const PARA = /[\n\u2029]+/;
const paragraphsOf = (node, opacity) => {
  const parts = [];
  const re = new RegExp(PARA.source, 'g');
  let from = 0;
  for (let m = re.exec(node.characters); ; m = re.exec(node.characters)) {
    const to = m ? m.index : node.characters.length;
    if (node.characters.slice(from, to).trim()) parts.push({ from, to });
    if (!m) break;
    from = m.index + m[0].length;
  }
  if (parts.length < 2) return null;
  return parts.map(({ from: a, to: b }) => {
    const { style, fills } = mainStyle({ ...node, characters: node.characters.slice(a, b), characterStyleOverrides: (node.characterStyleOverrides || []).slice(a, b) });
    return { paint: paintOf(fills, opacity), weight: style.fontWeight };
  });
};

const textItem = (node, box, opacity) => {
  const { style, fills } = mainStyle(node);
  const paint = paintOf(fills, opacity);
  const lh = style.lineHeightPx || style.fontSize * 1.2;
  const lines = Math.max(1, Math.round(box.h / lh));
  const fixed = !style.textAutoResize || style.textAutoResize === 'NONE' || style.textAutoResize === 'TRUNCATE';
  const item = {
    id: node.id, text: applyCase(node.characters, style.textCase), ...box, align: style.textAlignHorizontal || 'LEFT',
    size: style.fontSize, weight: style.fontWeight, family: style.fontFamily, lineHeight: lh, autoLineHeight: style.lineHeightUnit === 'INTRINSIC_%' || !style.lineHeightPx, letterSpacing: style.letterSpacing || 0,
    paint, lines, firstCy: box.y + lh / 2, lastCy: box.y + box.h - lh / 2, boxes: [], paras: paragraphsOf(node, opacity),
  };
  if (!fixed) return item;
  if (style.textAlignVertical === 'CENTER' && lines === 1) return { ...item, lines: null, firstCy: box.y + box.h / 2, lastCy: box.y + box.h / 2 };
  if (style.textAlignVertical === 'BOTTOM') return { ...item, lines: null, firstCy: null };
  if (style.textAlignVertical === 'CENTER') return { ...item, lines: null, firstCy: null, lastCy: null };
  return { ...item, lines: null, lastCy: null };
};

const intersect = (a, b) => { const x = Math.max(a.x, b.x); const y = Math.max(a.y, b.y); return { x, y, w: Math.min(a.x + a.w, b.x + b.w) - x, h: Math.min(a.y + a.h, b.y + b.h) - y }; };
const contains = (s, b) => s.x <= b.x + 2 && s.y <= b.y + 2 && s.x + s.w >= b.x + b.w - 2 && s.y + s.h >= b.y + b.h - 2;
const sameBox = (a, b, tol = 2) => ['x', 'y', 'w', 'h'].every((k) => Math.abs(a[k] - b[k]) <= tol);
const opaque = (fill) => !!fill && fill.type === 'SOLID' && fill.alpha > 0.99 && !fill.image;
const area = (b) => b.w * b.h;

const boxesOf = (text, shapes, background) => {
  const around = shapes.filter((s) => !s.soft && contains(s, text.shown || text) && (s.z < text.z || !opaque(s.fill)));
  const groups = [];
  around.sort((a, b) => area(a) - area(b) || b.z - a.z).forEach((s) => {
    const g = groups.find((l) => sameBox(l[0], s));
    if (g) g.push(s); else groups.push([s]);
  });
  const boxes = groups.map((g) => {
    const layers = g.sort((a, b) => b.z - a.z);
    const painted = layers.filter((l) => l.fill);
    const line = layers.find((l) => l.stroke);
    const fill = !painted.length || opaque(painted[0].fill) || painted.length === 1 ? (painted[0] || { fill: null }).fill : { type: 'MIXED' };
    return { ...(painted[0] || layers[0]), fill, stroke: line ? line.stroke : null, strokeWidth: line ? line.strokeWidth : layers.some((l) => l.strokeWidth === null) ? null : 0 };
  });
  let under = background;
  for (let i = boxes.length - 1; i >= 0; i--) {
    const b = boxes[i];
    if (b.stroke && b.stroke.type === 'SOLID' && b.stroke.alpha <= 0.99) b.stroke = under ? { ...b.stroke, hex: blend(b.stroke.hex, b.stroke.alpha, under), alpha: 1 } : { type: 'MIXED' };
    if (b.fill && b.fill.type === 'SOLID' && !b.fill.image && b.fill.alpha <= 0.99 && under) b.fill = { ...b.fill, hex: blend(b.fill.hex, b.fill.alpha, under), alpha: 1 };
    if (b.fill) under = opaque(b.fill) ? b.fill.hex : null;
  }
  return { boxes, under };
};

const joinMarks = (marks) => {
  const icons = [];
  marks.forEach((m) => {
    let box = { ...m };
    for (let i = icons.length - 1; i >= 0; i--) {
      const gap = intersect(icons[i], box);
      if (gap.w < -3 || gap.h < -3) continue;
      const x = Math.min(icons[i].x, box.x);
      const y = Math.min(icons[i].y, box.y);
      box = { ...icons[i], x, y, w: Math.max(icons[i].x + icons[i].w, box.x + box.w) - x, h: Math.max(icons[i].y + icons[i].h, box.y + box.h) - y };
      icons.splice(i, 1);
    }
    icons.push(box);
  });
  return icons.filter((i) => Math.max(i.w, i.h) >= 8 && Math.max(i.w, i.h) <= 64);
};

const parseFigma = (json) => {
  const root = rootOf(json);
  if (!root || !root.absoluteBoundingBox) throw new DesignError('The Figma data has no frame with a size. Link to one page frame, not to a whole Figma page.');
  const o = root.absoluteBoundingBox;
  const texts = [];
  const images = [];
  const shapes = [];
  const marks = [];
  const hints = { slider: 0, play: 0, chevrons: 0 };
  let z = 0;
  const walk = (node, opacity, clip) => {
    if (node.visible === false) return;
    const op = opacity * (node.opacity === undefined ? 1 : node.opacity);
    if (op < 0.01) return;
    z++;
    if (node !== root) {
      if (/slider|carousel|swiper|pagination/i.test(node.name || '')) hints.slider++;
      if (/^(play|video)\b|play[ _-]?button/i.test(node.name || '')) hints.play++;
    }
    const b = node.absoluteBoundingBox;
    const full = b && { x: b.x - o.x, y: b.y - o.y, w: b.width, h: b.height };
    const box = full && intersect(full, clip);
    const inside = box && box.w > 0 && box.h > 0;
    if (node.type === 'TEXT') {
      if (inside && box.h >= full.h / 2 && node.characters && node.characters.trim()) texts.push({ ...textItem(node, full, op), shown: box, z });
      return;
    }
    if (inside && node !== root && !['GROUP', 'LINE', 'VECTOR', 'BOOLEAN_OPERATION', 'STAR', 'REGULAR_POLYGON'].includes(node.type)) {
      const fill = paintOf(node.fills, op);
      const sides = node.individualStrokeWeights;
      const underline = sides && !(sides.top > 0 && sides.right > 0 && sides.bottom > 0 && sides.left > 0);
      const stroke = node.strokeWeight > 0 && !(underline && !paintOf(node.fills, op)) ? paintOf(node.strokes, op) : null;
      const radius = node.type === 'ELLIPSE' ? Math.min(box.w, box.h) / 2 : node.cornerRadius !== undefined ? node.cornerRadius : node.rectangleCornerRadii ? null : 0;
      const soft = node.type === 'ELLIPSE' || (node.effects || []).some((e) => e.type === 'LAYER_BLUR' && e.visible !== false);
      const shape = { id: node.id, name: node.name, ...box, z, soft, fill, stroke, strokeWidth: node.individualStrokeWeights ? null : stroke ? node.strokeWeight : 0, radius };
      if (fill || stroke) shapes.push(shape);
      if (fill && fill.image && box.w >= 24 && box.h >= 24) images.push(shape);
    }
    if (inside && ['VECTOR', 'BOOLEAN_OPERATION', 'STAR', 'REGULAR_POLYGON'].includes(node.type) && Math.max(box.w, box.h) >= 5 && Math.max(box.w, box.h) <= 64 && (paintOf(node.fills, op) || paintOf(node.strokes, op))) marks.push({ id: node.id, name: node.name, ...box });
    let inner = node.clipsContent && box ? box : clip;
    (node.children || []).forEach((c) => {
      if (!c.isMask) { walk(c, op, inner); return; }
      const m = c.absoluteBoundingBox;
      if (c.visible !== false && m) inner = intersect({ x: m.x - o.x, y: m.y - o.y, w: m.width, h: m.height }, inner);
    });
  };
  walk(root, 1, { x: 0, y: 0, w: o.width, h: o.height });
  const rootFill = paintOf(root.fills || root.background, 1);
  const background = opaque(rootFill) ? rootFill.hex : '#FFFFFF';
  const last = (list, same) => list.filter((a, i) => !list.slice(i + 1).some((b) => same(a, b)));
  const kept = last(texts, (a, b) => a.text === b.text && sameBox(a, b)).map(({ paint, paras, ...t }) => {
    const { boxes, under } = boxesOf(t, shapes, background);
    const colorOf = (p) => (!p || p.type !== 'SOLID' ? null : p.alpha > 0.99 ? p.hex : under ? blend(p.hex, p.alpha, under) : null);
    return { ...t, boxes, color: colorOf(paint), paras: paras && paras.map((q) => ({ color: colorOf(q.paint), weight: q.weight })) };
  });
  hints.chevrons = marks.filter((m) => Math.max(m.w, m.h) <= 10 && m.w / m.h >= 0.4 && m.w / m.h <= 0.8).length;
  return { hints, source: 'figma', width: o.width, height: o.height, background, repeated: texts.length - kept.length, texts: kept, images: last(images, sameBox), icons: joinMarks(marks) };
};

module.exports = { parseFigmaUrl, fetchFigma, parseFigma };
