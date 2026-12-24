class DesignError extends Error {}

const rgbToHex = (rgb) => `#${rgb.map((v) => v.toString(16).padStart(2, '0')).join('')}`.toUpperCase();
const hexToRgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const colorDiff = (a, b) => Math.max(...hexToRgb(a).map((v, i) => Math.abs(v - hexToRgb(b)[i])));

const blend = (hex, alpha, under) => rgbToHex(hexToRgb(hex).map((v, i) => Math.round(v * alpha + hexToRgb(under)[i] * (1 - alpha))));

const parseCssColor = (css) => {
  const mixed = String(css).match(/^color\(srgb ([^)]+)\)/);
  if (mixed) {
    const [r, g, b, a] = mixed[1].split(/[ /]+/).map((x) => (x === 'none' ? 0 : Number(x)));
    return { hex: rgbToHex([r, g, b].map((x) => Math.round(Math.min(1, Math.max(0, x)) * 255))), alpha: a === undefined ? 1 : a };
  }
  const n = (String(css).match(/^rgba?\(([^)]+)\)/) || [])[1];
  if (!n) return null;
  const v = n.split(/[ ,/]+/).map(Number);
  return { hex: rgbToHex(v.slice(0, 3).map(Math.round)), alpha: v[3] === undefined ? 1 : v[3] };
};

const CHARS = { '\u2018': "'", '\u2019': "'", '\u201c': '"', '\u201d': '"', '\u2013': '-', '\u2014': '-', '\u2011': '-', '\u00a0': ' ', '\u2028': ' ', '\u2029': ' ' };
const DROP = /[\u200b\u200c\u200d\u00ad\ufeff]/;

const normalize = (text) => {
  const map = [];
  let out = '';
  [...String(text).split('')].forEach((c, i) => {
    if (DROP.test(c)) return;
    const n = CHARS[c] || (/\s/.test(c) ? ' ' : c);
    if (n === ' ' && (out === '' || out.endsWith(' '))) return;
    if (n === '*' && out.endsWith(' ')) { out = out.slice(0, -1); map.pop(); }
    const low = n.toLowerCase();
    out += low.length === 1 ? low : n;
    map.push(i);
  });
  if (out.endsWith(' ')) { out = out.slice(0, -1); map.pop(); }
  return { text: out, map };
};

const similarity = (a, b) => {
  const grams = (s) => { const m = new Map(); for (let i = 0; i < s.length - 1; i++) { const g = s.slice(i, i + 2); m.set(g, (m.get(g) || 0) + 1); } return m; };
  if (a === b) return 1;
  if (a.length < 2 || b.length < 2) return 0;
  const ga = grams(a);
  let hit = 0;
  grams(b).forEach((n, g) => { hit += Math.min(n, ga.get(g) || 0); });
  return (2 * hit) / (a.length + b.length - 2);
};

const safeUrl = (url) => { try { const u = new URL(url); return u.protocol === 'file:' ? u.pathname.split('/').pop() : u.origin + u.pathname; } catch { return String(url).split('?')[0]; } };

module.exports = { DesignError, rgbToHex, colorDiff, blend, parseCssColor, normalize, similarity, safeUrl };
