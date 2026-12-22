const fs = require('fs');
const path = require('path');
const { REPO_ROOT, CACHE_DIR } = require('../config');
const { DesignError, rgbToHex } = require('./util');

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

const textItem = (node, box, opacity) => {
  const { style, fills } = mainStyle(node);
  const paint = paintOf(fills, opacity);
  const lh = style.lineHeightPx || style.fontSize * 1.2;
  const lines = Math.max(1, Math.round(box.h / lh));
  const fixed = !style.textAutoResize || style.textAutoResize === 'NONE' || style.textAutoResize === 'TRUNCATE';
  const item = {
    id: node.id, text: applyCase(node.characters, style.textCase), ...box, align: style.textAlignHorizontal || 'LEFT',
    size: style.fontSize, weight: style.fontWeight, family: style.fontFamily, lineHeight: lh, letterSpacing: style.letterSpacing || 0,
    color: paint && paint.type === 'SOLID' && paint.alpha > 0.99 ? paint.hex : null, lines, firstCy: box.y + lh / 2, lastCy: box.y + box.h - lh / 2, boxes: [],
  };
  if (!fixed) return item;
  if (style.textAlignVertical === 'CENTER' && lines === 1) return { ...item, lines: null, firstCy: box.y + box.h / 2, lastCy: box.y + box.h / 2 };
  if (style.textAlignVertical === 'BOTTOM') return { ...item, lines: null, firstCy: null };
  if (style.textAlignVertical === 'CENTER') return { ...item, lines: null, firstCy: null, lastCy: null };
  return { ...item, lines: null, lastCy: null };
};

const parseFigma = (json) => {
  const root = rootOf(json);
  if (!root || !root.absoluteBoundingBox) throw new DesignError('The Figma data has no frame with a size. Link to one page frame, not to a whole Figma page.');
  const o = root.absoluteBoundingBox;
  const texts = [];
  const images = [];
  const shapes = [];
  const walk = (node, opacity) => {
    if (node.visible === false) return;
    const op = opacity * (node.opacity === undefined ? 1 : node.opacity);
    if (op < 0.01) return;
    const b = node.absoluteBoundingBox;
    const box = b && { x: b.x - o.x, y: b.y - o.y, w: b.width, h: b.height };
    const inside = box && box.x < o.width && box.x + box.w > 0 && box.y < o.height && box.y + box.h > 0;
    if (node.type === 'TEXT') {
      if (inside && node.characters && node.characters.trim()) {
        const item = textItem(node, box, op);
        item.boxes = [...shapes].reverse().filter((s) => s.x <= box.x + 2 && s.y <= box.y + 2 && s.x + s.w >= box.x + box.w - 2 && s.y + s.h >= box.y + box.h - 2);
        texts.push(item);
      }
      return;
    }
    if (inside && node !== root && !['GROUP', 'LINE', 'VECTOR', 'BOOLEAN_OPERATION', 'STAR', 'REGULAR_POLYGON'].includes(node.type)) {
      const fill = paintOf(node.fills, op);
      const stroke = node.strokeWeight > 0 && !node.individualStrokeWeights ? paintOf(node.strokes, op) : null;
      const radius = node.type === 'ELLIPSE' ? Math.min(box.w, box.h) / 2 : node.cornerRadius !== undefined ? node.cornerRadius : node.rectangleCornerRadii ? null : 0;
      const shape = { id: node.id, name: node.name, ...box, fill, stroke, strokeWidth: node.individualStrokeWeights ? null : stroke ? node.strokeWeight : 0, radius };
      if (fill || stroke) shapes.push(shape);
      if (fill && fill.image && box.w >= 24 && box.h >= 24) images.push(shape);
    }
    (node.children || []).forEach((c) => walk(c, op));
  };
  walk(root, 1);
  const rootFill = paintOf(root.fills || root.background, 1);
  return { source: 'figma', width: o.width, height: o.height, background: rootFill && rootFill.type === 'SOLID' && rootFill.alpha > 0.99 ? rootFill.hex : '#FFFFFF', texts, images };
};

module.exports = { parseFigmaUrl, fetchFigma, parseFigma };
