const hexToRgb = (hex) => {
  if (!hex || hex === 'transparent') return 'rgba(0, 0, 0, 0)';
  const h = hex.replace('#', '');
  const n = parseInt(h.length === 3 ? h.split('').map((c) => c + c).join('') : h, 16);
  return `rgb(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255})`;
};

const px = (v) => parseFloat(v);
const near = (a, b, tol = 0.6) => Math.abs(a - b) <= tol;

const parseButtonVars = (css) => {
  const out = {};
  const grab = (block) => {
    const v = {};
    block.replace(/--btn-(bg|text|border|bg-hover|text-hover|border-hover|radius|pad|pad-mobile|size|line-height):([^;}]+)/g, (_, k, val) => { v[k] = val.trim(); });
    return v;
  };
  const base = css.match(/\.btn,\.hs-button\{([^}]*)\}/);
  if (base) out.primary = grab(base[1]);
  css.replace(/(?<=^|\})\s*\.btn-([a-z-]+)\{([^}]*)\}/g, (_, name, block) => { if (!out[name]) out[name] = grab(block); });
  return out;
};

module.exports = { hexToRgb, px, near, parseButtonVars };
